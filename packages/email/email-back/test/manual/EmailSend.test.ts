import {describe, expect, test} from "vitest";
import {EmailLayoutServiceFactory, EmailTransportServiceFactory} from "../../src/index.js";

//Sends a real email with the EMAIL_* variables of the environment: EMAIL_TEST_TO=me@example.com npm run testSend
describe.skipIf(!process.env.EMAIL_TEST_TO)("Email send", () => {

    test("sends with the configured account", async () => {
        const result = await EmailTransportServiceFactory.instance.sendEmail({
            to: process.env.EMAIL_TEST_TO,
            subject: 'Drax email test',
            html: EmailLayoutServiceFactory.instance.html('<p>Drax email test</p>'),
        });
        expect(result.rejected).toEqual([]);
    });
});
