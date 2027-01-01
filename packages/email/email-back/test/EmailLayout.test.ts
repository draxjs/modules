import {afterEach, describe, expect, test, vi} from "vitest";
import {EmailLayoutService, EmailLayoutServiceFactory} from "../src/index.js";
import {setEmailEnv} from "./helpers/emailEnv.js";

const CENTERED = 'text-align: center; vertical-align: middle;';

afterEach(() => setEmailEnv());

describe("Email layout factory", () => {

    test("EMAIL_HEADER_CENTERED=false aligns the header to the left", () => {
        setEmailEnv({EMAIL_HEADER_CENTERED: 'false'});
        expect(EmailLayoutServiceFactory.instance.header).not.toContain(CENTERED);
    });

    test.each([{}, {EMAIL_HEADER_CENTERED: 'true'}])("centers the header: %o", env => {
        setEmailEnv(env as Record<string, string>);
        expect(EmailLayoutServiceFactory.instance.header).toContain(CENTERED);
    });

    test("EMAIL_HEADER_COLOR sets the color of the title", () => {
        setEmailEnv({EMAIL_HEADER_TITLE: 'Title', EMAIL_HEADER_COLOR: 'lime'});
        const {header} = EmailLayoutServiceFactory.instance;
        expect(header).toContain('color: lime;');
        expect(header).not.toContain('#333333');
    });

    test("does not print the options", () => {
        const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
        setEmailEnv({EMAIL_HEADER_TITLE: 'Title'});
        expect(EmailLayoutServiceFactory.instance.options.headerTitle).toBe('Title');
        expect(log).not.toHaveBeenCalled();
        log.mockRestore();
    });
});

describe("Email layout", () => {

    test("returns a complete document with the body", () => {
        const html = new EmailLayoutService().html('<p>Body</p>').trim();
        expect(html).toMatch(/^<!DOCTYPE html>/);
        expect(html).toContain('<p>Body</p>');
        expect(html).toMatch(/<\/body>\s*<\/html>$/);
    });

    test("keeps the default color of the title", () => {
        expect(new EmailLayoutService({headerTitle: 'Title'}).header).toContain('color: #333333;');
    });

    test("headerTitleStyle can set its own color", () => {
        const {header} = new EmailLayoutService({headerTitle: 'Title', headerTitleStyle: 'color: yellow;'});
        expect(header).toContain('<h1 style="color: yellow;"');
    });

    test("shows the image instead of the logo and title", () => {
        const {header} = new EmailLayoutService({headerImage: 'image.png', headerLogo: 'logo.png', headerTitle: 'Title'});
        expect(header).toContain('image.png');
        expect(header).not.toContain('logo.png');
        expect(header).not.toContain('<h1');
    });

    test("shows logo and title together", () => {
        const {header} = new EmailLayoutService({headerLogo: 'logo.png', headerTitle: 'Title'});
        expect(header).toContain('logo.png');
        expect(header).toContain('Title</h1>');
    });

    test("shows the footer parts in order", () => {
        const {footer} = new EmailLayoutService({
            footerCopyright: 'My Company', footerContent: '<p>Content</p>', footerUnsubscribe: '<a>Unsubscribe</a>'
        });
        expect(footer).toMatch(new RegExp(`&copy; ${new Date().getFullYear()} My Company.*<p>Content</p><a>Unsubscribe</a>`, 's'));
    });
});
