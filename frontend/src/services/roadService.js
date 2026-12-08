const API_URL =
    import.meta.env.VITE_API_URL || "http://localhost:5000/api";

// GET CONNECTED PARTS WITHIN MAP BOUNDS
export const getConnectedRoadParts = async (bounds) => {

    const params = new URLSearchParams({
        west: bounds.getWest(),
        south: bounds.getSouth(),
        east: bounds.getEast(),
        north: bounds.getNorth()
    });

    const response = await fetch(
        `${API_URL}/roads/connected-parts?${params}`
    );

    const result = await response.json();

    if (!response.ok || !result.success) {
        throw new Error(
            result.message || "Failed to retrieve road geometries"
        );
    }

    return result.data;
};


// GET CONNECTED PART DETAIL
export const getConnectedPartById = async (partId) => {

    const response = await fetch(
        `${API_URL}/roads/connected-parts/${partId}`
    );

    const result = await response.json();

    if (!response.ok || !result.success) {
        throw new Error(
            result.message || "Failed to retrieve road details"
        );
    }

    return result.data;
};

export const getRoadGeometryByName = async (name) => {

    const params = new URLSearchParams({ name });

    const response = await fetch(
        `${API_URL}/roads/connected-parts/search?${params}`
    );

    const result = await response.json();

    if (!response.ok || !result.success) {
        throw new Error(
            result.message || "Gagal mengambil geometri jalan"
        );
    }

    return result.data;
};