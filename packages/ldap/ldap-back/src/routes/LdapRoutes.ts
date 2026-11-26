import type {FastifyInstance} from 'fastify';
import {LoginBodyRequestSchema, LoginBodyResponseSchema} from '@drax/identity-back';
import {z} from 'zod';
import LdapController from '../controller/LdapController.js';

export default async function LdapRoutes(fastify: FastifyInstance) {
    const controller = new LdapController();
    fastify.post('/api/ldap/login', {
        config: {identityJwt: 'ignore'},
        schema: {
            tags: ['LDAP'],
            body: z.toJSONSchema(LoginBodyRequestSchema),
            response: {200: z.toJSONSchema(LoginBodyResponseSchema)}
        }
    }, (request, reply) => controller.auth(request, reply));
}
