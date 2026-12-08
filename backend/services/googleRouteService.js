const GOOGLE_ROUTES_URL =
    "https://routes.googleapis.com/directions/v2:computeRoutes";

// Decode Google Encoded Polyline
const decodePolyline = (encoded) => {
    let index = 0;
    let lat = 0;
    let lng = 0;

    const coordinates = [];

    while (index < encoded.length) {
        let result = 0;
        let shift = 0;
        let byte;

        do {
            byte = encoded.charCodeAt(index++) - 63;
            result |= (byte & 0x1f) << shift;
            shift += 5;
        } while (byte >= 0x20);

        const deltaLat =
            result & 1 ? ~(result >> 1) : result >> 1;

        lat += deltaLat;

        result = 0;
        shift = 0;

        do {
            byte = encoded.charCodeAt(index++) - 63;
            result |= (byte & 0x1f) << shift;
            shift += 5;
        } while (byte >= 0x20);

        const deltaLng =
            result & 1 ? ~(result >> 1) : result >> 1;

        lng += deltaLng;

        coordinates.push([
            lng / 1e5,
            lat / 1e5
        ]);
    }

    return coordinates;
};


// ==========================================
// FIND ROUTE USING GOOGLE ROUTES API
// ==========================================

export const findGoogleRoute = async (
    startLongitude,
    startLatitude,
    endLongitude,
    endLatitude,
    travelMode = "DRIVE"
) => {

    const apiKey = process.env.GOOGLE_MAPS_API_KEY;

    if (!apiKey || apiKey === "ganti") {
        const osrmProfile = travelMode === "WALK" ? "foot" : "driving";
        const osrmUrl = `https://router.project-osrm.org/route/v1/${osrmProfile}/${startLongitude},${startLatitude};${endLongitude},${endLatitude}?overview=full&geometries=geojson&steps=true`;
        const osrmRes = await fetch(osrmUrl);
        if (!osrmRes.ok) {
            throw new Error("Gagal menghitung rute dari OSRM");
        }
        const osrmData = await osrmRes.json();
        if (!osrmData.routes || osrmData.routes.length === 0) {
            throw new Error("Rute tidak ditemukan");
        }
        const routes = osrmData.routes.map((r) => {
            const distanceMeters = Math.round(r.distance);
            let durationSeconds;
            if (travelMode === "WALK") {
                // ~5 km/jam (1.39 m/s)
                durationSeconds = Math.max(60, Math.round(distanceMeters / 1.39));
            } else if (travelMode === "TWO_WHEELER") {
                // ~35 km/jam (9.72 m/s)
                durationSeconds = Math.max(60, Math.round(distanceMeters / 9.72));
            } else {
                // DRIVE: ~27 km/jam (7.5 m/s) untuk lalu lintas dalam kota Medan
                durationSeconds = Math.max(60, Math.round(distanceMeters / 7.5));
            }
            return {
                travel_mode: travelMode,
                distance_meters: distanceMeters,
                distance_km: Number((distanceMeters / 1000).toFixed(2)),
                duration: `${durationSeconds}s`,
                duration_seconds: durationSeconds,
                encoded_polyline: "",
                geometry: r.geometry,
                steps: r.legs?.flatMap((leg) =>
                    leg.steps?.map((step) => ({
                        instruction: step.maneuver?.type
                            ? `${step.maneuver.type}${step.maneuver.modifier ? ` ${step.maneuver.modifier}` : ""} ${step.name || ""}`.trim()
                            : (step.name || ""),
                        distance_meters: Math.round(step.distance),
                        duration: `${Math.round(step.duration)}s`
                    })) || []
                ) || []
            };
        });
        const primaryRoute = routes[0];
        return {
            travel_mode: travelMode,
            total_routes: routes.length,
            primary_route: primaryRoute,
            routes,
            ...primaryRoute
        };
    }

    const validModes = [
        "DRIVE",
        "TWO_WHEELER",
        "WALK"
    ];

    if (!validModes.includes(travelMode)) {
        throw new Error("Invalid travel mode");
    }

    const requestBody = {
        origin: {
            location: {
                latLng: {
                    latitude: startLatitude,
                    longitude: startLongitude
                }
            }
        },

        destination: {
            location: {
                latLng: {
                    latitude: endLatitude,
                    longitude: endLongitude
                }
            }
        },

        travelMode,

        computeAlternativeRoutes: true,

        polylineQuality: "HIGH_QUALITY",

        languageCode: "id",

        units: "METRIC"
    };

    if (travelMode === "DRIVE") {
        requestBody.routingPreference = "TRAFFIC_AWARE";
    }

    const response = await fetch(GOOGLE_ROUTES_URL, {

        method: "POST",

        headers: {
            "Content-Type": "application/json",
            "X-Goog-Api-Key": apiKey,

            "X-Goog-FieldMask": [
                "routes.distanceMeters",
                "routes.duration",
                "routes.polyline.encodedPolyline",
                "routes.routeLabels",
                "routes.legs.steps.navigationInstruction.instructions",
                "routes.legs.steps.distanceMeters",
                "routes.legs.steps.staticDuration"
            ].join(",")
        },

        body: JSON.stringify(requestBody)

    });

    const result = await response.json();

    if (!response.ok) {
        console.error("Google Routes API Error:", result);

        throw new Error(
            result.error?.message || "Google Routes API request failed"
        );
    }

    if (!result.routes || result.routes.length === 0) {
    throw new Error("No route found");
}

// Proses seluruh rute dari Google
const routes = result.routes.map((route, index) => {

    const encodedPolyline =
        route.polyline?.encodedPolyline;

    const coordinates = encodedPolyline
        ? decodePolyline(encodedPolyline)
        : [];

    const durationSeconds = parseInt(
        route.duration?.replace("s", "") || "0",
        10
    );

    return {
        route_id: index,

        route_label:
            route.routeLabels?.[0] ||
            (index === 0 ? "DEFAULT_ROUTE" : "ALTERNATE_ROUTE"),

        is_primary: index === 0,

        travel_mode: travelMode,

        distance_meters: route.distanceMeters,

        distance_km: Number(
            (route.distanceMeters / 1000).toFixed(2)
        ),

        duration: route.duration,

        duration_seconds: durationSeconds,

        encoded_polyline: encodedPolyline,

        geometry: {
            type: "LineString",
            coordinates
        },

        steps: route.legs?.flatMap(leg =>
            leg.steps?.map(step => ({
                instruction:
                    step.navigationInstruction?.instructions || "",

                distance_meters: step.distanceMeters,

                duration: step.staticDuration
            })) || []
        ) || []
    };
});

// Rute pertama merupakan rute utama
const primaryRoute = routes[0];

return {
    travel_mode: travelMode,

    total_routes: routes.length,

    primary_route: primaryRoute,

    // Semua rute dikirim ke frontend
    routes: routes,

    // Kompatibilitas dengan frontend lama
    ...primaryRoute
};

};
