/** After a sign-in: remember the person's IDs on this phone (newest first) and open the chosen one. */
export function openSignedIn(ids: { token: string; code: string; business: string; seat: string; chosen: boolean }[]) {
  try {
    const old = JSON.parse(localStorage.getItem("chitty.ids") || "[]") as { seat?: string }[];
    const fresh = [...ids].sort((a, b) => Number(b.chosen) - Number(a.chosen)).map(({ token, code, business, seat }) => ({ token, code, business, seat }));
    localStorage.setItem("chitty.ids", JSON.stringify([...fresh, ...old.filter((o) => !fresh.some((f) => f.seat === o.seat))].slice(0, 12)));
  } catch {}
  window.location.replace(`/m/${ids.find((x) => x.chosen)!.token}`);
}
