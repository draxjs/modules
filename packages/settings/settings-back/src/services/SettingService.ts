import {ISettingRepository} from "../interfaces/ISettingRepository";
import {settingSchema} from "../schemas/SettingSchema.js";
import {ISetting, ISettingBase, SettingValue} from "@drax/settings-share";
import {NotFoundError, ValidationError} from "@drax/common-back";
import {AbstractService} from "@drax/crud-back";
import {DraxCache, ZodErrorToValidationError} from "@drax/common-back";
import {ZodError} from "zod";

class SettingService extends AbstractService<ISetting, ISettingBase, ISettingBase> {

    protected _repository: ISettingRepository
    protected _cache: DraxCache<ISetting> = new DraxCache({ namespace: 'settings:setting' })

    constructor(repostitory: ISettingRepository) {
        super(repostitory, settingSchema)
        this._repository = repostitory
    }


    async cache(key: string): Promise<ISetting> {
        return this._cache.getOrLoad(key,
            async () => {
                return await this.findByKey(key)
            },
            20000)
    }

    async cacheValue(key: string): Promise<any> {
        let setting = await this.cache(key)
        return setting?.value
    }

    async findByKey(key: string): Promise<ISetting | undefined> {
        return this._repository.findOneBy("key", key)
    }

    async fetchAll(): Promise<ISetting[]> {
        return await this._repository.fetchAll()
    }

    async fetchGrouped(): Promise<{ [key: string]: ISetting[] }> {
        const settings = await this._repository.fetchAll()
        return settings.reduce((acc, setting) => {
            if (!acc[setting.category]) {
                acc[setting.category] = [];
            }
            acc[setting.category].push(setting);
            return acc;
        }, {} as { [key: string]: ISetting[] });
    }

    async updateValue(id: string, value: SettingValue, updatedBy: string): Promise<ISetting | undefined> {
        const setting = await this.findById(id)
        if (!setting) {
            throw new NotFoundError()
        }
        if(setting.regex){
            const regex = new RegExp(setting.regex)
            const values = Array.isArray(value) ? value : [value]
            if (!values.every(v => regex.test(String(v)))) {
                throw new ValidationError([
                    {field: 'value', reason: "setting.invalid_regex", value: value}
                ])
            }
        }
        const updated = await this._repository.updatePartial(id, {value, updatedBy})
        await this._cache.delete(setting.key)
        return updated
    }

    async updatePartial(id: string, data: any): Promise<ISetting> {
        const setting = await super.updatePartial(id, data)
        if (setting) {
            await this._cache.delete(setting.key)
        }
        return setting
    }

    async delete(id: string): Promise<boolean> {
        const setting = await this.findById(id)
        const result = await super.delete(id)
        if (setting) {
            await this._cache.delete(setting.key)
        }
        return result
    }

    async create(data: ISettingBase): Promise<ISetting> {
        try {
            await settingSchema.parseAsync(data)
            const setting = await this._repository.create(data)
            await this._cache.delete(data.key)
            return setting
        } catch (e) {
            console.error("Error on create setting", e)
            if (e instanceof ZodError) {
                throw ZodErrorToValidationError(e, data)
            }
            throw e
        }
    }

    async update(id: string, data: ISettingBase): Promise<ISetting> {
        try {
            await settingSchema.parseAsync(data)
            //Borramos el valor para evitar el conflicto de actualización
            delete data.value
            const setting = await this._repository.update(id, data)
            await this._cache.delete(data.key)
            return setting
        } catch (e) {
            console.error("Error on update setting", e)
            if (e instanceof ZodError) {
                throw ZodErrorToValidationError(e, data)
            }
            throw e
        }
    }

    async createOrUpdate(data: ISettingBase): Promise<ISetting> {
        try {
            await settingSchema.parseAsync(data)
            const setting = await this._repository.findOneBy("key", data.key)
            if (setting) {
                delete data.value
                const updated = await this._repository.updatePartial(setting._id, data)
                await this._cache.delete(data.key)
                return updated
            } else {
                const created = await this._repository.create(data)
                await this._cache.delete(data.key)
                return created
            }
        } catch (e) {
            console.error("Error on create or update setting", e)
            if (e instanceof ZodError) {
                throw ZodErrorToValidationError(e, data)
            }
            throw e
        }
    }

}

export default SettingService
export {SettingService}
