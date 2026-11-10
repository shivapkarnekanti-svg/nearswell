// Builds data/places.json from GeoNames dumps (CC BY 4.0, https://www.geonames.org).
// Inputs (downloaded by hand or by `npm run data`): data/cities5000.txt, data/admin1.txt
import { readFileSync, writeFileSync } from "node:fs";

const cities = readFileSync("data/cities5000.txt", "utf8").split("\n").filter(Boolean);
const admin1 = {};
for (const line of readFileSync("data/admin1.txt", "utf8").split("\n").filter(Boolean)) {
  const [code, name] = line.split("\t");
  admin1[code] = name;
}

// [name, asciiName, lat, lon, population, countryCode, admin1Code]
const places = cities.map((line) => {
  const f = line.split("\t");
  return [f[1], f[2], Number(f[4]), Number(f[5]), Number(f[14]), f[8], f[10]];
});

writeFileSync("data/places.json", JSON.stringify({ admin1, places }));
console.log(`places: ${places.length}, admin1: ${Object.keys(admin1).length}`);
