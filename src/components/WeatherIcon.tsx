import type { Weather } from "@/lib/types";
import { weatherKind } from "@/lib/format";

export function WeatherIcon({ weather }: { weather: Weather }) {
  const kind = weatherKind(weather);
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true">
      {kind === "partly" ? <Partly /> : null}
      {kind === "clear" ? <Clear /> : null}
      {kind === "cloudy" ? <Cloud /> : null}
      {kind === "rain" ? (
        <>
          <Cloud y={-4} />
          <path d="M22 50l-2 6M32 50l-2 6M42 50l-2 6" />
        </>
      ) : null}
      {kind === "storm" ? (
        <>
          <Cloud y={-6} />
          <path d="M30 44l-6 10h8l-6 10" />
        </>
      ) : null}
      {kind === "snow" ? (
        <>
          <Cloud y={-4} />
          <path d="M22 50v6M19 53h6M42 50v6M39 53h6M32 48v6M29 51h6" />
        </>
      ) : null}
      {kind === "fog" ? <path d="M10 24h44M8 32h48M12 40h40M16 48h32" /> : null}
      {kind === "night" ? <path d="M40 14a16 16 0 1 0 10 28 18 18 0 1 1-10-28z" /> : null}
    </svg>
  );
}

function Clear() {
  return (
    <>
      <circle cx="32" cy="32" r="10" />
      <path d="M32 8v6M32 50v6M8 32h6M50 32h6M14.9 14.9l4.2 4.2M44.9 44.9l4.2 4.2M14.9 49.1l4.2-4.2M44.9 19.1l4.2-4.2" />
    </>
  );
}

function Partly() {
  return (
    <>
      <circle cx="24" cy="22" r="8" />
      <path d="M24 6v4M24 34v2M8 22h4M37 22h3M12.7 10.7l2.8 2.8M33.2 10.7l-2.8 2.8M12.7 33.3l2.8-2.8" />
      <path d="M22 50h24a9 9 0 0 0 0-18 12 12 0 0 0-22.6 3.4A7.4 7.4 0 0 0 22 50z" />
    </>
  );
}

function Cloud({ y = 0 }: { y?: number }) {
  return <path d="M16 48h30a10 10 0 0 0 .4-20 13 13 0 0 0-25 3.6A8.5 8.5 0 0 0 16 48z" transform={y ? `translate(0 ${y})` : undefined} />;
}
