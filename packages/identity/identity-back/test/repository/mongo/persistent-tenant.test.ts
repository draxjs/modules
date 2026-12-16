import {afterAll, beforeAll, describe, expect, it} from 'vitest'
import {COMMON, CommonConfig, DraxConfig, mongoose} from '@drax/common-back'
import MongoInMemory from '../../setup/MongoInMemory.js'
import {RoleModel} from '../../../src/models/RoleModel.js'
import {UserModel} from '../../../src/models/UserModel.js'
import UserServiceFactory from '../../../src/factory/UserServiceFactory.js'
import CreateOrUpdateRole from '../../../src/setup/CreateOrUpdateRole.js'

describe('Persistent tenant with MongoDB', () => {
    const mongo = new MongoInMemory()
    const engine = DraxConfig.getAll()[CommonConfig.DbEngine]

    beforeAll(async () => {
        await mongo.connect()
        DraxConfig.set(CommonConfig.DbEngine, COMMON.DB_ENGINES.MONGODB)
    })

    afterAll(async () => {
        DraxConfig.set(CommonConfig.DbEngine, engine)
        await mongo.dropAndClose()
    })

    it('allows legacy roles and applies the updated policy even for dangling tenant references', async () => {
        const role = {name: 'Legacy', readonly: true, permissions: []}
        const {insertedId} = await RoleModel.collection.insertOne(role)
        const tenant = new mongoose.Types.ObjectId().toString()
        const users = UserServiceFactory()
        const user = await users.create({name: 'Member', username: 'member', email: 'member@example.test',
            phone: '123', active: true, password: 'Local-Member-42!', role: insertedId.toString()}, tenant)
        const id = user._id.toString()
        expect((await UserModel.findById(id)).tenant.toString()).toBe(tenant)
        const updated = await CreateOrUpdateRole({...role, allowPersistentTenant: false})
        expect(updated.allowPersistentTenant).toBe(false)
        await expect(users.updatePartial(id, {name: 'Renamed'})).rejects.toMatchObject({
            errors: [{field: 'tenant', reason: 'user.persistentTenantForbidden'}]
        })
        await users.updatePartial(id, {tenant: null})
        expect((await UserModel.findById(id)).tenant).toBeNull()
    })
})
