import net from "node:net";
import type {AddressInfo} from "node:net";

/** Minimal local SMTP server: it records the commands and messages received. Nothing leaves the machine. */
async function startSmtpServer({startTls = false} = {}) {
    const commands: string[] = [];
    const messages: string[] = [];
    const sockets = new Set<net.Socket>();

    const server = net.createServer(socket => {
        let message: string[] | null = null;
        let buffer = '';
        const reply = (text: string) => socket.write(`${text}\r\n`);

        sockets.add(socket);
        socket.on('error', () => undefined);
        socket.on('close', () => sockets.delete(socket));
        socket.on('data', chunk => {
            //0x16 starts a TLS handshake, which this server does not complete
            if (chunk[0] === 0x16) {
                commands.push('<TLS>');
                socket.destroy();
                return;
            }
            buffer += chunk.toString();
            const lines = buffer.split('\r\n');
            buffer = lines.pop() as string;
            for (const line of lines) {
                if (message) {
                    if (line === '.') {
                        messages.push(message.join('\n'));
                        message = null;
                        reply('250 queued');
                    } else {
                        message.push(line);
                    }
                    continue;
                }
                commands.push(line);
                if (line.startsWith('EHLO')) reply(`250-localhost\r\n${startTls ? '250-STARTTLS\r\n' : ''}250 AUTH PLAIN XOAUTH2`);
                else if (line.startsWith('AUTH')) reply('235 authenticated');
                else if (line === 'STARTTLS') reply('220 go ahead');
                else if (line === 'DATA') {
                    message = [];
                    reply('354 send the message');
                } else if (line === 'QUIT') socket.end('221 bye\r\n');
                else reply('250 ok');
            }
        });
        reply('220 localhost');
    });

    await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));

    return {
        commands,
        messages,
        port: (server.address() as AddressInfo).port,
        close: () => new Promise<void>(resolve => {
            sockets.forEach(socket => socket.destroy());
            server.close(() => resolve());
        })
    };
}

type SmtpServer = Awaited<ReturnType<typeof startSmtpServer>>;

export {startSmtpServer}
export type {SmtpServer}
