import {IRoleRepository} from "../interfaces/IRoleRepository";
import {UnauthorizedError, ValidationError, ZodErrorToValidationError} from "@drax/common-back"
import { AbstractService } from "@drax/crud-back"
import {RoleBaseSchema, RoleCreateSchema} from "../schemas/RoleSchema.js";
import {ZodError} from "zod";
import {IDraxPaginateOptions, IDraxPaginateResult} from "@drax/crud-share";
import {type IRoleBase, type IRole, TenantPolicy} from "@drax/identity-share";
import UserServiceFactory from "../factory/UserServiceFactory.js";

class RoleService extends AbstractService<IRole, IRoleBase, IRoleBase> {

    _repository: IRoleRepository

    constructor(roleRepostitory: IRoleRepository) {
        super(roleRepostitory, RoleBaseSchema)
        this._repository = roleRepostitory
    }

    async create(roleData: IRoleBase): Promise<IRole> {
        try {
            roleData.name = roleData?.name?.trim()
            const {tenantPolicy} = await RoleCreateSchema.parseAsync(roleData)
            return await this._repository.create({...roleData, tenantPolicy})
        } catch (e) {
            console.error("Error creating role", e)
            if (e instanceof ZodError) {
                throw ZodErrorToValidationError(e, roleData)
            }
            throw e
        }
    }

    private async validatePolicyChange(id: string, policy?: TenantPolicy, system = false) {
        const current = await this.findById(id)
        if (!system && current.readonly) {
            throw new ValidationError([{field: 'name', reason: 'role.readonly', value: current.name}])
        }
        if (!policy || policy === current.tenantPolicy || policy === TenantPolicy.Optional) return

        const forbidden = policy === TenantPolicy.Forbidden
        if (await UserServiceFactory().hasUsersByRoleAndTenantPresence(id, forbidden)) {
            throw new ValidationError([{
                field: 'tenantPolicy',
                reason: forbidden ? 'role.usersWithTenant' : 'role.usersWithoutTenant'
            }])
        }
    }

    async updatePartial(id: string, data: Partial<IRoleBase>): Promise<IRole> {
        await this.validatePolicyChange(id, data.tenantPolicy)
        return super.updatePartial(id, data)
    }

    async update(id: string, roleData: IRoleBase): Promise<IRole> {
        return this.updateRole(id, roleData, false)
    }

    async systemUpdate(id: string, roleData: IRoleBase): Promise<IRole> {
        return this.updateRole(id, roleData, true)
    }

    private async updateRole(id: string, roleData: IRoleBase, system: boolean): Promise<IRole> {
        try {
            roleData.name = roleData?.name?.trim()
            await RoleBaseSchema.parseAsync(roleData)
            await this.validatePolicyChange(id, roleData.tenantPolicy, system)
            return await this._repository.update(id, roleData)
        } catch (e) {
            if (e instanceof ZodError) {
                throw ZodErrorToValidationError(e, roleData)
            }
            throw e
        }
    }

    async delete(id: string): Promise<boolean> {
        try {
            const currentRole = await this.findById(id)
            if(currentRole.readonly){
                throw new UnauthorizedError()
            }
            const deletedRole = await this._repository.delete(id);
            return deletedRole;
        } catch (e) {
            console.error("Error deleting role", e)
            throw e
        }
    }

    async systemDelete(id: string): Promise<boolean> {
        try {
            const deletedRole = await this._repository.delete(id);
            return deletedRole;
        } catch (e) {
            console.error("Error deleting role", e)
            throw e
        }
    }

    async findById(id: string): Promise<IRole | null> {
        try{
            const role: IRole = await this._repository.findById(id);
            return role
        }catch (e){
            console.error("Error finding role by id", e)
            throw e;
        }

    }

    async findByName(name: string): Promise<IRole | null> {
        try{
            const role: IRole = await this._repository.findByName(name);
            return role
        }catch (e){
            console.error("Error finding role by name", e)
            throw e;
        }

    }

    async fetchAll(): Promise<IRole[]> {
        const roles: IRole[] = await this._repository.fetchAll();
        return roles
    }

    async search(value: any, limit=1000, filters=[]): Promise<IRole[]> {
        const roles: IRole[] = await this._repository.search(value, limit, filters);
        return roles;
    }

    async paginate({
                       page = 1,
                       limit = 5,
                       orderBy = '',
                       order = "asc",
                       search = '',
                       filters = []
                   }: IDraxPaginateOptions): Promise<IDraxPaginateResult<IRole>> {
        try{
            const pagination = await this._repository.paginate({page, limit, orderBy, order, search, filters});
            return pagination;
        }catch (e){
            console.error("Error paginating roles", e)
            throw e;
        }

    }


}

export default RoleService
