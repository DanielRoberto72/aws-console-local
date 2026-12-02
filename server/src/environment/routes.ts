import type { FastifyInstance, FastifyReply } from 'fastify';
import { BadRequestError } from '../http/errors.js';
import type { EnvironmentService, ExportedFile } from './environmentService.js';

const idParams = { type: 'object', required: ['id'], properties: { id: { type: 'string', maxLength: 64 } } } as const;
const title = { type: 'string', minLength: 1, maxLength: 120 } as const;
const description = { type: 'string', maxLength: 1000 } as const;

const download = (reply: FastifyReply, { file, filename, contentType }: ExportedFile) =>
  reply.header('content-type', contentType).header('content-disposition', `attachment; filename="${filename}"`).send(file);

export function environmentRoutes(app: FastifyInstance, environment: EnvironmentService): void {
  app.get('/api/environment', async () => environment.status());

  app.get<{ Querystring: { redacted?: boolean } }>(
    '/api/environment/export',
    { schema: { querystring: { type: 'object', properties: { redacted: { type: 'boolean' } } } } },
    async (request, reply) => download(reply, await environment.export({ redacted: request.query.redacted === true })),
  );

  app.post('/api/environment/import', async (request, reply) => {
    const part = await request.file();
    if (!part) throw new BadRequestError('Nenhum arquivo enviado.');
    await environment.import(await part.toBuffer(), part.filename || 'arquivo');
    return reply.status(202).send({ ok: true });
  });

  app.post('/api/environment/reset', async (_request, reply) => {
    await environment.reset();
    return reply.status(202).send({ ok: true });
  });

  // Pontos de restauração

  app.get('/api/environment/restore-points', async () => ({ restorePoints: await environment.restorePoints() }));

  app.post<{ Body: { title: string } }>(
    '/api/environment/restore-points',
    { schema: { body: { type: 'object', required: ['title'], additionalProperties: false, properties: { title } } } },
    async (request, reply) => reply.status(201).send(await environment.createRestorePoint(request.body.title.trim())),
  );

  app.post<{ Params: { id: string } }>('/api/environment/restore-points/:id/restore', { schema: { params: idParams } }, async (request, reply) => {
    await environment.restore(request.params.id);
    return reply.status(202).send({ ok: true });
  });

  app.get<{ Params: { id: string } }>('/api/environment/restore-points/:id/download', { schema: { params: idParams } }, async (request, reply) =>
    download(reply, await environment.restorePointFile(request.params.id)),
  );

  app.delete<{ Params: { id: string } }>('/api/environment/restore-points/:id', { schema: { params: idParams } }, async (request, reply) => {
    await environment.deleteRestorePoint(request.params.id);
    return reply.status(204).send();
  });

  // Modelos de laboratório

  app.get('/api/environment/templates', async () => ({ templates: await environment.templates() }));

  app.post<{ Body: { title: string; description?: string } }>(
    '/api/environment/templates',
    { schema: { body: { type: 'object', required: ['title'], additionalProperties: false, properties: { title, description } } } },
    async (request, reply) => reply.status(201).send(await environment.saveTemplate(request.body.title.trim(), request.body.description?.trim() ?? '')),
  );

  app.post<{ Params: { id: string } }>('/api/environment/templates/:id/load', { schema: { params: idParams } }, async (request, reply) => {
    await environment.loadTemplate(request.params.id);
    return reply.status(202).send({ ok: true });
  });

  app.get<{ Params: { id: string } }>('/api/environment/templates/:id/download', { schema: { params: idParams } }, async (request, reply) =>
    download(reply, await environment.templateFile(request.params.id)),
  );

  app.delete<{ Params: { id: string } }>('/api/environment/templates/:id', { schema: { params: idParams } }, async (request, reply) => {
    await environment.deleteTemplate(request.params.id);
    return reply.status(204).send();
  });
}
