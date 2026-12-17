import {DynamicEntityI18n} from "@drax/dynamic-vue/i18n"
import {IdentityI18nMessages} from "@drax/identity-front"
import {LdapI18nMessages} from '@drax/ldap-front';
import {CommonI18nMessages } from "@drax/common-front"
import {SettingI18nMessages } from "@drax/settings-front"
import {MediaI18nMessages } from "@drax/media-front"
import {DashboardI18nMessages } from "@drax/dashboard-front"
import {AuditI18nMessages } from "@drax/audit-front"
import {AiI18nMessages } from "@drax/ai-front"
import {CrudI18nMessages } from "@drax/crud-front"
import {RecoveryI18nMessages} from "@drax/recovery-front"
import merge from 'deepmerge'
import {LocaleMessages} from "vue-i18n";
import people from '../modules/people/i18n/index'
import main from './main-i18n'


const messages = merge.all([
  main,
  DynamicEntityI18n,
  people,
  SettingI18nMessages,
  CommonI18nMessages,
  IdentityI18nMessages,
  LdapI18nMessages,
  MediaI18nMessages,
  DashboardI18nMessages,
  AuditI18nMessages,
  AiI18nMessages,
  RecoveryI18nMessages,
  CrudI18nMessages
]) as LocaleMessages<any>

export default messages
