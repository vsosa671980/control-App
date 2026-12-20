import { HttpErrorResponse, HttpInterceptorFn } from "@angular/common/http";
import { AuthStore } from "./auth-store";
import { inject } from "@angular/core";

import { catchError, throwError } from "rxjs";
import { Router } from "@angular/router";

// core/auth/auth-interceptor.ts
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const token = inject(AuthStore).token();
  if (!token) return next(req);

  return next(req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }));
};


export const authErrorInterceptor: HttpInterceptorFn = (req, next) => {
  const authStore = inject(AuthStore);
  const router = inject(Router);
  const requestSession = authStore.sessionSnapshot();

  return next(req).pipe(
    catchError((error: HttpErrorResponse) => {
      if (error.status === 401 && requestSession !== null && authStore.sessionSnapshot() === requestSession) {
        authStore.clear();
        router.navigateByUrl('/login');
      }
      return throwError(() => error);
    }),
  );
};
