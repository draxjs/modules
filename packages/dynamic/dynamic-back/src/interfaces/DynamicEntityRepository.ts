import type {Types} from 'mongoose';
import type {DynamicEntity} from '@drax/dynamic-share';

export interface StoredDynamicEntity extends Omit<DynamicEntity, 'tenant'> {
    tenant?: Types.ObjectId | null;
    collectionSuffix?: string;
    legacySource?: boolean;
    revision: number;
    provisioning?: boolean;
}
