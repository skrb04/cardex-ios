/** Branded loading screen shown while the app is booting or figuring out
 * whether there's a signed-in session, so neither moment ever exposes a
 * blank frame or (worse) a flash of the signed-out marketing landing page
 * to someone who's actually already signed in. */
export function AppSplash() {
  return (
    <div className="app-splash" aria-hidden="true">
      <img src="/icons/icon-192.png" alt="" width={192} height={192} />
      <p className="font-display text-2xl font-bold uppercase italic">
        ApexGarage<span className="text-primary">.</span>
      </p>
      <p className="font-data text-[0.62rem] font-bold uppercase text-muted-foreground">
        Booting collection
      </p>
    </div>
  );
}
