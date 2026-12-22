import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { validate } from 'class-validator';
import { AdminDAO } from '../dao/admin.dao';
import { AdminCreateDTO } from '../dto/admin.dto';
import { AdminRole } from '../model/admin';
import { AdminService } from '../service/admin.service';
import { connection } from '../util/connection';
import { FULL_NAME_MESSAGE } from '../util/fullName';

const passwordHelp = 'Use pelo menos 6 caracteres com maiúscula, minúscula, número e símbolo (máximo de 72 bytes).';
const migrateHelp = 'Confira o banco configurado e execute npm run db:migrate antes de criar a conta.';
class InputError extends Error {}

export async function bootstrapAdmin(dao: AdminDAO, input: NodeJS.ReadStream, output: NodeJS.WriteStream) {
    if (!input.isTTY || !output.isTTY) throw new InputError('Execute o comando em um terminal interativo.');
    await dao.assertBootstrapAvailable();
    output.write(`Criar o primeiro Super Admin no banco ${process.env.DB_NAME || 'api_portal_feira'}.\n`);
    const data = await readAdmin(input, output);
    await new AdminService(dao).registerFirstSuperAdmin(data);
    output.write('Super Admin criado. Acesse /admin/login com o e-mail e a senha cadastrados.\n');
}

async function readAdmin(input: NodeJS.ReadStream, output: NodeJS.WriteStream): Promise<AdminCreateDTO> {
    let hidden = false;
    const echo = new Writable({
        write(chunk, _encoding, done) {
            if (!hidden) output.write(chunk);
            done();
        },
    });
    const rl = createInterface({ input, output: echo, terminal: true, historySize: 0 });
    const cancel = new AbortController();
    rl.once('SIGINT', () => rl.close());
    rl.once('close', () => cancel.abort());
    const ask = async (label: string, secret = false) => {
        hidden = secret;
        if (secret) output.write(label);
        const answer = await rl.question(secret ? '' : label, { signal: cancel.signal });
        if (secret) output.write('\n');
        return answer;
    };

    try {
        const data = new AdminCreateDTO();
        data.role = AdminRole.SUPER_ADMIN;
        data.name = (await ask('Nome completo: ')).trim();
        data.email = (await ask('E-mail: ')).trim().toLowerCase();
        output.write(passwordHelp + '\n');
        data.password = await ask('Senha (oculta): ', true);
        if (data.password !== await ask('Confirme a senha: ', true)) {
            throw new InputError('As senhas não coincidem.');
        }
        const errors = await validate(data);
        if (errors.some(e => e.property === 'name')) throw new InputError(FULL_NAME_MESSAGE);
        if (errors.some(e => e.property === 'email')) throw new InputError('Informe um e-mail válido.');
        if (errors.length) throw new InputError(passwordHelp);
        return data;
    } finally {
        rl.close();
    }
}

export function bootstrapError(error: unknown): string {
    if (error instanceof InputError) return error.message;
    // Never print raw SQL errors, parameters or credentials.
    switch ((error as NodeJS.ErrnoException | undefined)?.code) {
        case 'ABORT_ERR': return 'Operação cancelada.';
        case 'SUPER_ADMIN_EXISTS': return 'Já existe um Super Admin ativo. Use o painel ou recupere sua senha.';
        case 'ADMIN_EMAIL_IN_USE': return 'Este e-mail já está cadastrado. Nenhuma conta foi alterada.';
        case 'ADMIN_EMAIL_DISPOSABLE': return 'Use um e-mail permanente.';
        case 'ADMIN_EMAIL_DOMAIN_INVALID': return 'O domínio informado não recebe e-mails.';
        case 'ADMIN_EMAIL_DNS_UNAVAILABLE': return 'Falha ao verificar o domínio do e-mail. Tente novamente.';
        case 'MIGRATIONS_REQUIRED':
        case 'ER_BAD_DB_ERROR':
        case 'ER_NO_SUCH_TABLE':
        case 'ER_BAD_FIELD_ERROR': return migrateHelp;
        default: return 'Não foi possível confirmar a criação. Confira a conexão MySQL e as migrations.';
    }
}

async function main() {
    if (process.argv.length !== 2) throw new InputError('Execute npm run admin:bootstrap sem argumentos.');
    await bootstrapAdmin(new AdminDAO(), process.stdin, process.stdout);
}

if (require.main === module) {
    main().finally(() => connection.end()).catch(error => {
        console.error(bootstrapError(error));
        process.exitCode = 1;
    });
}
