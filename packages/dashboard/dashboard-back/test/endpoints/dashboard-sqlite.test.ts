import {mkdtempSync, rmSync} from "node:fs"
import {tmpdir} from "node:os"
import {join} from "node:path"
import {describe} from "vitest"
import {COMMON, CommonConfig, DraxConfig} from "@drax/common-back"
import dashboardEndpointTests from "../setup/dashboardEndpointTests"

const directory = mkdtempSync(join(tmpdir(), "drax-dashboard-"))

describe("dashboard endpoints on SQLite", () => {
    dashboardEndpointTests(async () => {
        DraxConfig.set(CommonConfig.DbEngine, COMMON.DB_ENGINES.SQLITE)
        DraxConfig.set(CommonConfig.SqliteDbFile, join(directory, "dashboard.sqlite"))
    }, async () => {
        rmSync(directory, {recursive: true, force: true})
    })
})
