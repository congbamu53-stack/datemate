
/* =====================================
   DateMate 店舗検索システム
   OpenStreetMap + Overpass API
===================================== */

const DATEMATE_API_URL =
  "https://summer-hall-0c97.congbamu53.workers.dev";

// 検索結果のキャッシュ
const dateMateCache = new Map();

// サーバーとの通信確認
async function checkDateMateServer() {
  const response = await fetch(`${DATEMATE_API_URL}/health`);

  if (!response.ok) {
    throw new Error("サーバーとの通信に失敗しました");
  }

  return await response.json();
}

// エリアの位置を取得
async function getAreaLocation(area) {
  const query = `${area} 大阪 日本`;

  const url = new URL(
    "https://nominatim.openstreetmap.org/search"
  );

  url.search = new URLSearchParams({
    q: query,
    format: "jsonv2",
    limit: "1",
    addressdetails: "1",
    "accept-language": "ja"
  }).toString();

  const response = await fetch(url);

  if (!response.ok) {
    throw new Error("エリア情報を取得できませんでした");
  }

  const data = await response.json();

  if (!data.length) {
    throw new Error("エリアが見つかりませんでした");
  }

  return {
    lat: Number(data[0].lat),
    lon: Number(data[0].lon)
  };
}

// 検索キーワードからカテゴリーを判定
function detectDateMateCategory(keyword) {
  const text = String(keyword || "").toLowerCase();

  if (/カフェ|喫茶|cafe/.test(text)) {
    return "cafe";
  }

  if (/散歩|公園|観光|お出かけ|遊び|walk/.test(text)) {
    return "walk";
  }

  if (/ディナー|夕食|晩ご飯|晩御飯|dinner/.test(text)) {
    return "dinner";
  }

  if (/ランチ|昼食|昼ご飯|昼御飯|lunch/.test(text)) {
    return "lunch";
  }

  return null;
}

// カテゴリーごとの検索条件
function getOverpassFilter(category) {
  switch (category) {
    case "cafe":
      return `
        nwr["amenity"="cafe"];
        nwr["shop"="bakery"];
      `;

    case "walk":
      return `
        nwr["leisure"="park"];
        nwr["tourism"="attraction"];
        nwr["historic"~".+"];
      `;

    case "dinner":
      return `
        nwr["amenity"="restaurant"];
        nwr["amenity"="fast_food"];
      `;

    case "lunch":
    default:
      return `
        nwr["amenity"="restaurant"];
        nwr["amenity"="fast_food"];
        nwr["amenity"="food_court"];
        nwr["amenity"="cafe"];
      `;
  }
}

// 住所を組み立てる
function makeDateMateAddress(tags) {
  if (tags["addr:full"]) {
    return tags["addr:full"];
  }

  const parts = [
    tags["addr:province"],
    tags["addr:city"],
    tags["addr:suburb"],
    tags["addr:quarter"],
    tags["addr:street"],
    tags["addr:housenumber"]
  ].filter(Boolean);

  if (parts.length) {
    return parts.join("");
  }

  return "住所情報なし（地図で確認してください）";
}

// 実在する店舗・施設を検索
async function searchRealPlacesByCategory(category, area) {
  const location = await getAreaLocation(area);

  const filters = getOverpassFilter(category);

  const query = `
    [out:json][timeout:25];
    (
      ${filters.replaceAll("nwr", `nwr(around:5000,${location.lat},${location.lon})`)}
    );
    out center tags 100;
  `;

  const response = await fetch(
    "https://overpass-api.de/api/interpreter",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded"
      },
      body: new URLSearchParams({
        data: query
      })
    }
  );

  if (!response.ok) {
    throw new Error("店舗データの取得に失敗しました");
  }

  const data = await response.json();

  const results = [];
  const usedNames = new Set();

  for (const item of data.elements || []) {
    const tags = item.tags || {};
    const name = tags.name || tags["name:ja"];

    if (!name || usedNames.has(name)) {
      continue;
    }

    const lat = item.lat ?? item.center?.lat;
    const lon = item.lon ?? item.center?.lon;

    if (lat == null || lon == null) {
      continue;
    }

    usedNames.add(name);

   
    const priceRanges = {
      cafe: [1500, 4000],
      restaurant: [3000, 8000],
      fast_food: [1200, 3000],
      food_court: [1500, 3500],
      park: [0, 1000],
      attraction: [1000, 5000]
    };

    const type = tags.amenity || tags.leisure || tags.tourism || "";
    const range = priceRanges[type] || null;

    results.push({
      name,
      address: makeDateMateAddress(tags),
      lat,
      lon,
      category: type,
      estimatedPriceMin: range ? range[0] : null,
      estimatedPriceMax: range ? range[1] : null,
      mapUrl:
        `https://www.google.com/maps/search/?api=1&query=${lat},${lon}`
    });

  }

  return results;
}

// 店名・施設名から住所を検索
async function searchPlaceByName(keyword, area) {
  const url = new URL(
    "https://nominatim.openstreetmap.org/search"
  );

  url.search = new URLSearchParams({
    q: `${keyword} ${area} 大阪 日本`,
    format: "jsonv2",
    limit: "5",
    addressdetails: "1",
    "accept-language": "ja"
  }).toString();

  const response = await fetch(url);

  if (!response.ok) {
    throw new Error("住所検索に失敗しました");
  }

  const data = await response.json();

  return data.map(place => ({
    name: place.name || place.display_name.split(",")[0],
    address: place.display_name,
    lat: Number(place.lat),
    lon: Number(place.lon),
    category: place.type || "",
    mapUrl:
      `https://www.google.com/maps/search/?api=1&query=${place.lat},${place.lon}`
  }));
}

// メイン検索関数
async function searchPlaces(keyword, area) {
  const searchArea = area || "大阪";
  const searchWord = String(keyword || "").trim();

  if (!searchWord) {
    throw new Error("検索キーワードがありません");
  }

  const cacheKey = `${searchArea}_${searchWord}`;

  if (dateMateCache.has(cacheKey)) {
    return dateMateCache.get(cacheKey);
  }

  const category = detectDateMateCategory(searchWord);

  let results;

  if (category) {
    results = await searchRealPlacesByCategory(
      category,
      searchArea
    );
  } else {
    results = await searchPlaceByName(
      searchWord,
      searchArea
    );
  }

  dateMateCache.set(cacheKey, results);

  return results;
}

// DateMateから使えるようにする
window.dateMateApi = {
  checkDateMateServer,
  searchPlaces
};
