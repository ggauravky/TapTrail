import { SPACE_COOKIE } from "@/lib/teams/roles";

/** In the browser: the place whose data this tab shows. A form sends it along, see actingSpace(). */
export const PERSONAL = "personal";
let shown = "";
export const setShown = (space: string) => {
  shown = space;
};
export const shownSpace = () => shown;

/** The place that this browser chose, maybe in another tab. */
export const chosenSpace = () =>
  document.cookie.split("; ").find((part) => part.startsWith(`${SPACE_COOKIE}=`))?.slice(SPACE_COOKIE.length + 1) || PERSONAL;

/** Only says which place to open. Every request asks the database whether the person may. */
export function chooseSpace(space: string): void {
  const secure = location.protocol === "https:" ? "; Secure" : "";
  document.cookie =
    space === PERSONAL
      ? `${SPACE_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax${secure}`
      : `${SPACE_COOKIE}=${space}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
}
