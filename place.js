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

// 店舗検索機能（次の段階で実装）
async function searchPlaces(keyword, area) {
  console.log("店舗検索リクエスト:", keyword, area);
  return [];
}

window.dateMateApi = {
  checkDateMateServer,
  searchPlaces
};
