import test from 'node:test';
import assert from 'node:assert/strict';
import { createFieldAuthMiddleware } from './field-auth.mjs';
import { signUserToken } from '../services/auth.service.mjs';
import { usersRepo } from '../repositories/users.repo.mjs';

function runMiddleware(mw, req) {
  let statusCode = 200;
  let body = null;
  let nextCalled = false;
  const res = {
    status(code) { statusCode = code; return this; },
    json(payload) { body = payload; return this; },
  };
  return Promise.resolve(mw(req, res, () => { nextCalled = true; })).then(() => ({ statusCode, body, nextCalled, req }));
}

test('field auth middleware enforces session roles', async () => {
  const original = usersRepo.findByNormalizedRunnerId;
  const env = { FIVEK_VERDE_JWT_SECRET: 'test-secret', SESSION_SECRET: 'test-secret', NODE_ENV: 'test' };
  const users = {
    normal: { normalizedRunnerId: 'normal', runnerId: 'N1', isAdmin: false, isRaceDirector: false, isVolunteer: false, sessionVersion: 1 },
    volunteer: { normalizedRunnerId: 'volunteer', runnerId: 'V1', isAdmin: false, isRaceDirector: false, isVolunteer: true, sessionVersion: 1 },
    director: { normalizedRunnerId: 'director', runnerId: 'D1', isAdmin: false, isRaceDirector: true, isVolunteer: false, sessionVersion: 1 },
    admin: { normalizedRunnerId: 'admin', runnerId: 'A1', isAdmin: true, isRaceDirector: false, isVolunteer: false, sessionVersion: 1 },
  };
  const cookieFor = (id, version = 1) => {
    const token = signUserToken({ sub: id, sv: version }, env);
    return `5kverde_session=${token}`;
  };
  const reqFor = (cookie) => ({ headers: cookie ? { cookie } : {} });
  const auth = createFieldAuthMiddleware(env);
  try {
    usersRepo.findByNormalizedRunnerId = async (id) => users[id] || null;

    assert.equal((await runMiddleware(auth.requireAnyUser, reqFor(''))).statusCode, 401);
    assert.equal((await runMiddleware(auth.requireFieldAuth, reqFor(''))).statusCode, 401);
    assert.equal((await runMiddleware(auth.requireAdminFieldAuth, reqFor(''))).statusCode, 401);
    assert.equal((await runMiddleware(auth.requireRaceDirectorFieldAuth, reqFor(''))).statusCode, 401);

    const normalAny = await runMiddleware(auth.requireAnyUser, reqFor(cookieFor('normal')));
    assert.equal(normalAny.nextCalled, true);
    assert.equal(normalAny.req.fivekField.scope, 'user');
    assert.equal((await runMiddleware(auth.requireFieldAuth, reqFor(cookieFor('normal')))).statusCode, 401);

    const volunteerField = await runMiddleware(auth.requireFieldAuth, reqFor(cookieFor('volunteer')));
    assert.equal(volunteerField.nextCalled, true);
    assert.equal(volunteerField.req.fivekField.scope, 'volunteer');
    assert.equal((await runMiddleware(auth.requireAdminFieldAuth, reqFor(cookieFor('volunteer')))).statusCode, 401);
    assert.equal((await runMiddleware(auth.requireRaceDirectorFieldAuth, reqFor(cookieFor('volunteer')))).statusCode, 401);

    const directorField = await runMiddleware(auth.requireRaceDirectorFieldAuth, reqFor(cookieFor('director')));
    assert.equal(directorField.nextCalled, true);
    assert.equal(directorField.req.fivekField.scope, 'race_director');
    assert.equal((await runMiddleware(auth.requireFieldAuth, reqFor(cookieFor('director')))).nextCalled, true);
    assert.equal((await runMiddleware(auth.requireAdminFieldAuth, reqFor(cookieFor('director')))).statusCode, 401);

    const adminField = await runMiddleware(auth.requireAdminFieldAuth, reqFor(cookieFor('admin')));
    assert.equal(adminField.nextCalled, true);
    assert.equal(adminField.req.fivekField.scope, 'admin');
    assert.equal((await runMiddleware(auth.requireFieldAuth, reqFor(cookieFor('admin')))).nextCalled, true);
    assert.equal((await runMiddleware(auth.requireRaceDirectorFieldAuth, reqFor(cookieFor('admin')))).nextCalled, true);

    const stale = await runMiddleware(auth.requireAdminFieldAuth, reqFor(cookieFor('admin', 0)));
    assert.equal(stale.statusCode, 401);
  } finally {
    usersRepo.findByNormalizedRunnerId = original;
  }
});
