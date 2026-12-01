import type {DynamicEntity} from '@drax/dynamic-share';

export interface StoredDynamicEntity extends DynamicEntity {
    legacySource?: boolean;
    revision: number;
    provisioning?: boolean;
}
