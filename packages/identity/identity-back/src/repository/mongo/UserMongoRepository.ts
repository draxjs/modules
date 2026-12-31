import {UserModel} from "../../models/UserModel.js";
import {
    mongoose,
    MongooseValidationErrorToValidationError,
    MongooseQueryFilter,
    MongooseSort,
    ValidationError, MongooseCastErrorToValidationError
} from "@drax/common-back"
import type {IUser, IUserCreate, IUserUpdate} from "@drax/identity-share";
import type {IUserRepository, IEmailVerificationClaim} from "../../interfaces/IUserRepository";
import {Cursor} from "mongoose";
import RoleMongoRepository from "./RoleMongoRepository.js";
import {IDraxFindOptions} from "@drax/crud-share";
import {AbstractMongoRepository} from "@drax/crud-back";

import type {ExternalAccount, ExternalUpdate} from '../../interfaces/IUserRepository.js';

class UserMongoRepository extends AbstractMongoRepository<IUser,IUserCreate,IUserUpdate> implements IUserRepository {
    protected roleRepository: RoleMongoRepository;

    protected _searchFields = ['name','username','email','phone']
    protected _populateFields = [
        {path: 'role', populate: {path: 'childRoles'} },
        {path: 'tenant'},
        ]
    protected _model = UserModel
    protected _lean = true

    constructor() {
        super()
        this.roleRepository = new RoleMongoRepository()
    }

    async create(userData: IUserCreate): Promise<IUser> {
        try{

            if(!await this.findRoleById(userData.role)){
                throw new ValidationError([{field: 'role', reason: 'validation.notfound', value: userData.role}])
            }

            const user: mongoose.HydratedDocument<IUser> = new UserModel(userData)
            await user.save()
            await user.populate(this._populateFields)
            return user.toObject()
        }catch (e){
            if(e instanceof mongoose.Error.ValidationError){
                throw MongooseValidationErrorToValidationError(e)
            }
            if (e instanceof mongoose.Error.CastError) {
                throw MongooseCastErrorToValidationError(e)
            }
            throw e
        }

    }

    async findRoleById(id: string) {
        return this.roleRepository.findById(id)
    }

    async hasUsersByRoleAndTenantPresence(role: string, assigned: boolean) {
        return !!await UserModel.exists({role, deleted: {$ne: true}, tenant: assigned ? {$ne: null} : null})
    }

    async findExternalAccounts(username: string, subject: string, requestedUsername: string): Promise<ExternalAccount[]> {
        const rows = await UserModel.find({$or: [{username: {$in: [username, requestedUsername]}}, {authSubject: subject}]})
            .select('username active email tenant authProvider +authSubject').limit(2).lean().exec();
        return rows.map(row => ({...row, _id: row._id.toString(), tenant: row.tenant?.toString()}));
    }

    async syncExternalAccount(current: ExternalAccount, update: ExternalUpdate): Promise<boolean> {
        const result = await UserModel.updateOne({
            _id: current._id, username: current.username, active: true, email: current.email,
            authProvider: current.authProvider ?? null, authSubject: current.authSubject ?? null,
            tenant: current.tenant ?? null
        }, {$set: update.email === current.email ? update : {...update, emailVerified: false,
            emailCode: null, emailCodeExpiresAt: null, emailVerificationLastAttemptAt: null, recoveryCode: null}},
        {runValidators: true, context: 'query'}).exec();
        return result.matchedCount === 1;
    }

    async findRoleAndTenantIds(id: string) {
        const user = await UserModel.findById(id).select('role tenant').lean().exec()
        return user ? {role: user.role.toString(), tenant: user.tenant?.toString()} : null
    }

    async findByUsername(username: string): Promise<IUser> {
        const user = await UserModel
            .findOne({username: username})
            .populate(['role','tenant'])
            .lean(this._lean)
            .exec()
        return user as IUser
    }

    async findByUsernameWithPassword(username: string): Promise<IUser> {
        const user = await UserModel
            .findOne({username: username})
            .select('+password +authSubject')
            .populate(['role','tenant'])
            .lean(this._lean)
            .exec()
        return user as IUser
    }

    async findByIdWithPassword(id: string): Promise<IUser> {
        const user = await UserModel.findById(id)
            .select('+password +authSubject')
            .populate(['role','tenant'])
            .lean(this._lean)
            .exec()
        return user as IUser
    }

    async findByEmail(email: string): Promise<IUser> {
        const user = await UserModel
            .findOne({email: email})
            .populate(['role','tenant'])
            .lean(this._lean)
            .exec()
        return user as IUser
    }

    async claimEmailVerification(claim: IEmailVerificationClaim): Promise<{email: string, emailCode: string} | null> {
        const reusable = {$and: [
            {$ne: [{$ifNull: ['$emailCode', '']}, '']},
            {$gt: [{$ifNull: ['$emailCodeExpiresAt', 0]}, claim.now]},
        ]};
        return await UserModel.findOneAndUpdate({
            email: {$eq: claim.email}, origin: 'Registry', emailVerified: false,
            $or: [
                {emailVerificationLastAttemptAt: null},
                {emailVerificationLastAttemptAt: {$lte: claim.cooldownBefore}},
            ],
        }, [{$set: {
            emailCode: {$cond: [reusable, '$emailCode', {$literal: claim.code}]},
            emailCodeExpiresAt: {$cond: [reusable, '$emailCodeExpiresAt', claim.expiresAt]},
            emailVerificationLastAttemptAt: claim.now,
        }}], {new: true, timestamps: false})
            .select('email +emailCode -_id').lean().exec() as {email: string, emailCode: string} | null;
    }

    async consumeEmailVerification(code: string, now: number): Promise<boolean> {
        const result = await UserModel.updateOne({
            emailCode: {$eq: code}, origin: 'Registry', emailVerified: false, emailCodeExpiresAt: {$gt: now},
        }, {$set: {emailVerified: true, active: true}, $unset: {emailCode: '', emailCodeExpiresAt: ''}}).exec();
        return result.modifiedCount === 1;
    }

    async findByEmailCode(code: string): Promise<IUser> {
        const user = await UserModel
            .findOne({emailCode: {$eq: code}, emailVerified: {$eq: false} })
            .populate(['role','tenant'])
            .lean(this._lean)
            .exec()
        return user as IUser
    }

    async findByPhoneCode(code: string): Promise<IUser> {
        const user = await UserModel
            .findOne({phoneCode: {$eq: code}, phoneVerified: {$eq: false} })
            .populate(['role','tenant'])
            .lean(this._lean)
            .exec()
        return user as IUser
    }

    async findByRecoveryCode(code: string, now: number): Promise<IUser> {
        const user = await UserModel
            .findOne({recoveryCode: {$eq: code}, recoveryCodeExpiresAt: {$gt: now}, active: {$eq: true} })
            .populate(['role','tenant'])
            .lean(this._lean)
            .exec()
        return user as IUser
    }

    async changePassword(id: string, password: string):Promise<boolean> {
        try{
        await UserModel.findOneAndUpdate({_id: id}, {password}).exec()
        return true
        }catch (e){
            console.error(e)
            return false
        }
    }

    async changeAvatar(id: string, avatar: string):Promise<boolean> {
        try{
            await UserModel.findOneAndUpdate({_id: id}, {avatar}).exec()
            return true
        }catch (e){
            console.error(e)
            return false
        }
    }

    async findCursor({
                         limit = 0,
                         orderBy = '',
                         order = false,
                         search = '',
                         filters = []
                     }: IDraxFindOptions): Promise<Cursor> {
        const query = {}

        if(search){
            if(mongoose.Types.ObjectId.isValid(search)) {
                query['_id'] = new mongoose.Types.ObjectId(search)
            }else{
                query['$or'] = this._searchFields.map(field => ({[field]: new RegExp(search.toString(), 'i')}))
            }
        }

        MongooseQueryFilter.applyFilters(query, filters, UserModel)

        const sort = MongooseSort.applySort(orderBy, order)

        return UserModel.find(query).populate(['role','tenant']).limit(limit).sort(sort).cursor() as Cursor;
    }
}

export default UserMongoRepository
