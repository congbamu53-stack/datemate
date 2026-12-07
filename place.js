
// DateMate サーバー接続設定
const DATEMATE_API_URL =
  "https://summer-hall-0c97.congbamu53.workers.dev";

// サーバーとの通信確認
async function checkDateMateServer() {
  const response = await fetch(`${DATEMATE_API_URL}/health`);

  if (!response.ok) {
    throw new Error("サーバーとの通信に失敗しました");
  }

  return await response.json();
}

// 店舗検索機能
async function searchPlaces(keyword, area) {
  const query = `${area || "大阪"} ${keyword}`;

  const url = new URL(
    "https://nominatim.openstreetmap.org/search"
  );

  url.search = new URLSearchParams({
    q: query,
    format: "jsonv2",
    limit: "8",
    addressdetails: "1",
    "accept-language": "ja"
  }).toString();

  const response = await fetch(url);

  if (!response.ok) {
    throw new Error("店舗検索に失敗しました");
  }

  const results = await response.json();

  return results.map(place => ({
    name: place.name || place.display_name.split(",")[0],
    address: place.display_name,
    lat: place.lat,
    lon: place.lon,
    category: place.type,
    mapUrl:
      `https://www.google.com/maps/search/?api=1&query=${place.lat},${place.lon}`
  }));
}

window.dateMateApi = {
  checkDateMateServer,
  searchPlaces
};
