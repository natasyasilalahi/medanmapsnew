import { API_URL } from "../config/api";

export const searchPlaces = async (query, signal) => {

    const response = await fetch(
        `${API_URL}/search?q=${encodeURIComponent(query)}`,
        { signal }
    );

    const result = await response.json();

    if (!response.ok || !result.success) {
        throw new Error(result.message || "Gagal mencari tempat");
    }

    return result.data;
};

export const searchPlacesByCategory = async (categoryId, limit = 100) => {

    const response = await fetch(
        `${API_URL}/search?category_id=${categoryId}&limit=${limit}`
    );

    const result = await response.json();

    if (!response.ok || !result.success) {
        throw new Error(result.message || "Gagal mengambil tempat berdasarkan kategori");
    }

    return result.data;
};