import type { DatabaseSync } from 'node:sqlite';
import type { Connect, Plugin } from 'vite';
import { isTextState } from '../../domain/textstate/textstate';
import { openTextStateDb, readTextState, textStateDbPath, writeTextState } from './textstate-db';
import { readValidBody, sendError, sendJson, sqliteApiPlugin } from '../platform/api-plugin';

const ROUTE = '/api/textstate';

export function textStateApiHandler(getDb: () => DatabaseSync): Connect.NextHandleFunction {
  return async (req, res, next) => {
    if (req.method === 'GET') {
      try {
        sendJson(res, readTextState(getDb()));
      } catch (err) {
        sendError(res, 500, err);
      }
      return;
    }

    if (req.method === 'PUT') {
      const body = await readValidBody(req, res, isTextState, 'a text state');
      if (body === undefined) return;
      try {
        writeTextState(getDb(), body);
        res.statusCode = 204;
        res.end();
      } catch (err) {
        sendError(res, 500, err);
      }
      return;
    }

    next();
  };
}

export function vjGuiTextStateApiPlugin(): Plugin {
  return sqliteApiPlugin({
    name: 'vj-gui-textstate-api',
    route: ROUTE,
    openDb: () => openTextStateDb(textStateDbPath()),
    handler: textStateApiHandler,
  });
}
