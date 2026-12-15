import { getRouteApi } from "@tanstack/react-router";

const authenticatedRoute = getRouteApi("/_authenticated");

/** The signed-in user, resolved by the _authenticated gate before any child renders. */
export function useCurrentUser() {
  return authenticatedRoute.useRouteContext().user;
}
