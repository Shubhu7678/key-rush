import { Router as createRouter, type NextFunction, type Request, type Response } from 'express';

type Handler = (request: Request, response: Response, next: NextFunction) => unknown;

/**
 * An Express router whose handlers may fail. Express 4 does not notice when an async handler throws: the visitor would
 * wait for an answer that never comes. Here the error goes to the error handler at the end of app.ts.
 */
export function Router() {
  const router = createRouter();
  for (const method of ['get', 'post', 'put', 'patch', 'delete', 'use'] as const) {
    const original = router[method].bind(router) as (...args: unknown[]) => unknown;
    (router as unknown as Record<string, unknown>)[method] = (...args: unknown[]) => original(...args.map((arg) => {
      // Routers and error handlers are passed on as they are.
      if (typeof arg !== 'function' || arg.length > 3 || 'stack' in arg) return arg;
      return (request: Request, response: Response, next: NextFunction) => {
        try {
          const result = (arg as Handler)(request, response, next);
          if (result instanceof Promise) result.catch(next);
        } catch (error) {
          next(error);
        }
      };
    }));
  }
  return router;
}
