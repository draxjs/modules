import {expect, test} from "vitest"
import sqlite from "better-sqlite3"
import {randomUUID} from "crypto"
import UserSqliteRepository from "../../../src/repository/sqlite/UserSqliteRepository"

test("adds the recovery columns to an existing users table and never returns them", async () => {
    const file = `/tmp/drax-identity-back-${randomUUID()}.sqlite`
    const db = new sqlite(file)
    db.exec("CREATE TABLE users (_id TEXT PRIMARY KEY, username TEXT UNIQUE, email TEXT UNIQUE)")
    db.exec("INSERT INTO users (_id, username, email) VALUES ('1', 'old', 'old@example.com')")
    const repository = new UserSqliteRepository(file)
    repository.build()

    const updated: any = await repository.updatePartial("1", {recoveryCode: "secret", recoveryCodeExpiresAt: 5} as any)
    expect(updated).not.toHaveProperty("recoveryCode")
    expect(updated).not.toHaveProperty("recoveryCodeExpiresAt")
    expect(db.prepare("SELECT recoveryCode, recoveryCodeExpiresAt FROM users").get()).toEqual({recoveryCode: "secret", recoveryCodeExpiresAt: 5})
    db.close()
})
