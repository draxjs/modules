import type {IDashboardBase} from "@drax/dashboard-share";
import AuditCrud from "../cruds/AuditCrud";


function createAuditDashboard(t: (key: string) => string): IDashboardBase {


    return {
        identifier: "audit",
        title: t('audit.dashboard'),
        cards: [
            {
                entity: 'Audit',
                type: "groupBy",
                entityInstance: AuditCrud.instance,
                title: t('audit.card.userEntityAction'),
                filters: [],
                layout: {
                    cols: 12, sm: 12, md: 12, lg: 12, cardVariant: "outlined", height: 400
                },
                groupBy: {
                    fields: ["user", "entity", "action"],
                    dateFormat: "day",
                    render: "table"
                }
            },
            {
                entity: 'Audit',
                type: "groupBy",
                entityInstance: AuditCrud.instance,
                title: t('audit.card.user'),
                filters: [],
                layout: {
                    cols: 12, sm: 12, md: 4, lg: 4, cardVariant: "outlined", height: 400
                },
                groupBy: {
                    fields: ["user"],
                    dateFormat: "day",
                    render: "pie"
                }
            },
            {
                entity: 'Audit',
                type: "groupBy",
                entityInstance: AuditCrud.instance,
                title: t('audit.card.entity'),
                filters: [],
                layout: {
                    cols: 12, sm: 12, md: 4, lg: 4, cardVariant: "outlined", height: 400
                },
                groupBy: {
                    fields: ["entity"],
                    dateFormat: "day",
                    render: "pie"
                }
            },
            {
                entity: 'Audit',
                type: "groupBy",
                entityInstance: AuditCrud.instance,
                title: t('audit.card.action'),
                filters: [],
                layout: {
                    cols: 12, sm: 12, md: 4, lg: 4, cardVariant: "outlined", height: 400
                },
                groupBy: {
                    fields: ["action"],
                    dateFormat: "day",
                    render: "pie"
                }
            },

        ]
    }
}

export {createAuditDashboard}
export default createAuditDashboard;
