const messages = {
    en: {
        audit: {
            entity: 'Audit',
            menu: 'Audit',
            crud: 'Manage Audit',
            dashboard: 'Audit Dashboard',
            from: 'From',
            to: 'To',
            noChanges: 'No changes',
            card: {
                userEntityAction: 'Audits by user, entity and action',
                user: 'Audits by user',
                entity: 'Audits by entity',
                action: 'Audits by action',
            },
            field: {
                _id: '_id',
                entity: 'entity',
                user: 'user',
                id: 'id',
                username: 'username',
                rolName: 'rolName',
                action: 'action',
                ip: 'ip',
                userAgent: 'userAgent',
                changes: 'changes',
                field: 'field',
                old: 'old value',
                new: 'new value',
                sessionId: 'sessionId',
                requestId: 'requestId',
                detail: 'detail',
                tenant: 'tenant',
                apiKey: 'apiKey',
                name: 'name',
                createdAt: 'Created at',
                resourceId: 'Resource ID',
            }
        },
        permission: {
            'audit':'Audit',
            'audit:view': 'View Audit',
            'audit:manage': 'Manage Audit',
        }
    },
    es: {
        audit: {
            entity: 'Auditoria',
            menu: 'Auditoria',
            crud: 'Gestionar Auditoria',
            dashboard: 'Auditoria Dashboard',
            from: 'Desde',
            to: 'Hasta',
            noChanges: 'Sin cambios',
            card: {
                userEntityAction: 'Auditorías por usuario, entidad y acción',
                user: 'Auditorías por usuario',
                entity: 'Auditorías por entidad',
                action: 'Auditorías por acción',
            },
            field: {
                _id: '_id',
                entity: 'Entidad',
                user: 'Usuario',
                id: 'id',
                username: 'Nombre de Usuario',
                rolName: 'Nombre del Rol',
                action: 'Acción',
                ip: 'IP',
                userAgent: 'UserAgent',
                changes: 'Cambios',
                field: 'Campo',
                old: 'Antiguo valor',
                new: 'Nuevo valor',
                sessionId: 'ID de Sesión',
                requestId: 'ID de Petición',
                detail: 'Detalle',
                tenant: 'Tenant',
                apiKey: 'ApiKey',
                name: 'Nombre',
                createdAt: 'Creado en',
                resourceId: 'ID de Recurso',
            }
        },
        permission: {
            'audit': 'Auditoria',
            'audit:view': 'Ver Auditoria',
            'audit:manage': 'Gestionar Auditoria',
        }
    }
}

export default messages;
