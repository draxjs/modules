import type {MenuItem} from '../types/menu'

const menu: MenuItem[] = [
  {
    icon: 'mdi-home',
    text:'HOME',
    link: { name: "Home" },
    gallery: false,
    auth: false
  },
  {
    icon: 'mdi-account-circle',
    text: 'Cobranzas',
    gallery: true,
    children: [
      {
        icon: 'mdi-map-marker-radius',
        text: 'Drax Agent',
        link: { name: "DraxAgentPage" },
        gallery: true,
        permission: 'agent:session'

      },
      {
        icon: 'mdi-currency-usd',
        text: 'Drax Agent Express',
        link: { name: "DraxAgentExpressPage" },
        gallery: true,
        permission: 'agent:session'

      },
      {
        icon: 'mdi-currency-usd',
        text: 'EA',
        link: { name: "ExpressAgent" },
        gallery: true,

      },
      {
        icon: 'mdi-currency-usd',
        text: 'AI TEST',
        link: { name: "AiTest" },
        gallery: true,
      },

    ],
  },

  {
    icon: 'mdi-database-edit-outline',
    text: 'dynamicentity.menu',
    link: { name: 'DynamicEntityCrudPage' },
    gallery: true,
    permission: 'dynamicentity:manage',
  },
  {
    icon: 'mdi-database-outline',
    text: 'dynamicentity.catalog',
    link: { name: 'DynamicEntityCatalogPage' },
    gallery: true,
    permission: 'dynamicentityrecord:view',
  },
  {
    icon: 'mdi-world',
    text: 'People',
    gallery: true,
    children: [
      {
        icon: 'mdi-person',
        text:'Person',
        link: { name: "PersonCrudPage" },
        gallery: true,
        permission: 'person:manage'
      },
      {
        icon: 'mdi-account-box-multiple',
        text:'person.dashboard',
        link: { name: "PersonDashboardPage" },
        gallery: true,
        permission: 'person:manage'
      },
      {
        icon: 'mdi-country',
        text:'Country',
        link: { name: "CountryCrudPage" },
        gallery: true,
        permission: 'country:manage'
      },
      {
        icon: 'mdi-language',
        text:'Language',
        link: { name: "LanguageCrudPage" },
        gallery: true,
        permission: 'language:manage'
      },
    ]
  },
  {
    icon: 'mdi-account-circle',
    text: 'Cobranzas',
    gallery: true,
    children: [
      {
        icon: 'mdi-map-marker-radius',
        text: 'Grupo Cobranza',
        link: { name: "GroupZoneCrudPage" },
        gallery: true,
        permission: 'groupzone:manage'
      },
      {
        icon: 'mdi-currency-usd',
        text: 'Cobranzas',
        link: { name: "CovenantCrudPage" },
        gallery: true,
        permission: 'covenant:manage'
      },


    ],
  },
  {
    icon: 'mdi-account-circle',
    text:'Admin',
    gallery: true,
    permission: 'user:manage',
    children: [
      {
        icon: 'mdi-domain',
        text:'Tenant',
        link: { name: "CrudTenant" },
        gallery: true,
        permission: 'tenant:manage'
      },
      {
        icon: 'mdi-chair-rolling',
        text:'Roles',
        link: { name: "CrudRole" },
        gallery: true,
        permission: 'role:manage'
      },

      {
        icon: 'mdi-table-account',
        text:'Users',
        link: { name: "CrudUser" },
        gallery: true,
        permission: 'user:manage'
      },
      {
        icon: 'mdi mdi-table-key',
        text:'Api Keys',
        link: { name: "CrudUserApiKey" },
        gallery: true,
        permission: 'userApiKey:manage'
      },
      {
        icon: 'mdi mdi-password',
        text:'Password Policy',
        link: { name: "PasswordPolicy" },
        gallery: true,
      },
      {
        icon: 'mdi mdi-cogs',
        text:'Settings',
        link: { name: "SettingPage" },
        gallery: true,
        permission: 'setting:manage'
      },

      {
        icon: 'mdi-account-arrow-right',
        text:'UserSession',
        link: { name: "UserSessionCrudPage" },
        gallery: true,
        permission: 'usersession:manage'
      },
      {
        icon: 'mdi-lock-alert-outline',
        text:'UserLoginFail',
        link: { name: "UserLoginFailCrudPage" },
        gallery: true,
        permission: 'userloginfail:manage'
      },
      {
        icon: 'mdi-view-dashboard-edit',
        text:'dashboard.menu',
        link: { name: "DashboardCrudPage" },
        gallery: true,
        permission: 'dashboard:manage'
      },
      {
        icon: 'mdi-police-badge',
        text:'audit.menu',
        link: { name: "AuditCrudPage" },
        gallery: true,
        permission: 'audit:manage'
      },
      {
        icon: 'mdi-file',
        text:'file.menu',
        link: { name: "FileCrudPage" },
        gallery: true,
        permission: 'file:manage'
      },
      {
        icon: 'mdi-robot',
        text:'ailog.menu',
        link: { name: "AILogCrudPage" },
        gallery: true,
        permission: 'ailog:manage'
      },
      {
        icon: 'mdi-robot',
        text:'agentsession.menu',
        link: { name: "AgentSessionCrudPage" },
        gallery: true,
        permission: 'agentsession:manage'
      },
      {
        icon: 'mdi-account-voice',
        text:'ttsvoice.menu',
        link: { name: "TTSVoiceCrudPage" },
        gallery: true,
        permission: 'ttsvoice:manage'
      },
    ]
  }

]

export default menu

export {
  menu
}
