import {COMMON, CommonConfig, DraxConfig} from '@drax/common-back';
import {UserModel, UserServiceFactory} from '@drax/identity-back';
import Database from 'better-sqlite3';

export default async function MigrateLdapUsers() {
    if (DraxConfig.getOrLoad(CommonConfig.DbEngine) === COMMON.DB_ENGINES.MONGODB) {
        await UserModel.collection.updateMany({origin: 'LDAP', authProvider: null}, [
            {$set: {
                authProvider: 'LDAP',
                authSubject: {$cond: [{$eq: [{$type: '$ldapDn'}, 'string']}, '$ldapDn', null]},
                password: '$$REMOVE'
            }},
            {$unset: 'ldapDn'}
        ]);
        return;
    }

    UserServiceFactory(); // Builds the Identity tables and adds new columns.
    const db = new Database(DraxConfig.getOrLoad(CommonConfig.SqliteDbFile));
    try {
        const legacyColumn = db.prepare("SELECT 1 FROM pragma_table_info('users') WHERE name = 'ldapDn'").get();
        if (legacyColumn) {
            db.prepare(`UPDATE users
                SET authProvider = 'LDAP', authSubject = ldapDn, ldapDn = NULL, password = NULL
                WHERE origin = 'LDAP' AND authProvider IS NULL`).run();
        } else {
            db.prepare("UPDATE users SET authProvider = 'LDAP', password = NULL WHERE origin = 'LDAP' AND authProvider IS NULL").run();
        }
    } finally {
        db.close();
    }
}
