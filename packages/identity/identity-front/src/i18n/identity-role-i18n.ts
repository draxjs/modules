const messages = {
    en: {
        role: {
            entity: 'Role',
            tenantPolicy: {
                required: 'Persistent tenant required',
                optional: 'Persistent tenant optional',
                forbidden: 'No persistent tenant',
            },
            usersWithTenant: 'Some users with this role have a tenant. Remove their tenant assignments before changing the policy.',
            usersWithoutTenant: 'Some users with this role have no tenant. Assign them a tenant before changing the policy.',
            menu: 'Roles',
            crud: 'Manage Roles',
            field:{
                name: "Name",
                permissions: "Username",
                childRoles: "ChildRoles",
                tenantPolicy: "Tenant policy",
                readonly: "Read Only",
            }
        }
    },
    es: {
        role:{
            entity: 'Rol',
            tenantPolicy: {
                required: 'Tenant persistente obligatorio',
                optional: 'Tenant persistente opcional',
                forbidden: 'Sin tenant persistente',
            },
            usersWithTenant: 'Hay usuarios de este rol con tenant asignado. Quitá esas asignaciones antes de cambiar la política.',
            usersWithoutTenant: 'Hay usuarios de este rol sin tenant asignado. Asignales un tenant antes de cambiar la política.',
            menu: 'Roles',
            crud: 'Gestionando Roles',
            field:{
                name: "Nombre",
                permissions: "Permisos",
                childRoles: "Roles gestionados",
                tenantPolicy: "Política de tenant",
                readonly: "Solo lectura",
            }
        }
    }
}


export default messages
