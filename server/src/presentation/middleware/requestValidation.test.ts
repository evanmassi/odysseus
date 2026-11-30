import express from 'express';
import supertest from 'supertest';
import { z } from 'zod';

import { logger } from '@infrastructure/logging/logger';

import { validateBody } from './requestValidation';

describe('validateBody', () => {
  it('logs which field failed but never what was typed', async () => {
    const warn = jest.spyOn(logger, 'warn').mockImplementation(() => logger);
    const app = express();
    app.use(express.json());
    app.post('/login', validateBody(z.object({ password: z.string().max(5) })), (_req, res) => {
      res.json({ ok: true });
    });

    const response = await supertest(app).post('/login').send({ password: 'hunter2-secret' });

    expect(response.status).toBe(400);
    expect(warn).toHaveBeenCalledTimes(1);
    const logged = JSON.stringify(warn.mock.calls[0]);
    expect(logged).toContain('password');
    expect(logged).not.toContain('hunter2-secret');
    warn.mockRestore();
  });
});
