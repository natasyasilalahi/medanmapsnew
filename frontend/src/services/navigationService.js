const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

export const getNavigationRoute = async ({
  start_lat,
  start_lng,
  end_lat,
  end_lng,
  travel_mode = "DRIVE"
}) => {
  const response = await fetch(`${API_URL}/navigation/route`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      start_lat,
      start_lng,
      end_lat,
      end_lng,
      travel_mode
    })
  });

  const result = await response.json();

  if (!response.ok || !result.success) {
    throw new Error(result.message || "Gagal mendapatkan rute");
  }

  return result.data;
};