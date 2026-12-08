import pool from "../config/database.js";

// ==========================================
// FIND NEAREST ROAD VERTEX
// ==========================================

const findNearestVertex = async (longitude, latitude) => {

    const query = `
        SELECT
            id,
            ST_Distance(
                geom::geography,
                ST_SetSRID(
                    ST_MakePoint($1, $2),
                    4326
                )::geography
            ) AS distance_m
        FROM road_vertices
        ORDER BY
            geom <-> ST_SetSRID(
                ST_MakePoint($1, $2),
                4326
            )
        LIMIT 1;
    `;

    const result = await pool.query(query, [
        longitude,
        latitude
    ]);

    if (result.rows.length === 0) {
        throw new Error("No road vertex found");
    }

    return result.rows[0];
};


// ==========================================
// FIND ROUTE USING DIJKSTRA
// ==========================================

export const findRoute = async (
    startLongitude,
    startLatitude,
    endLongitude,
    endLatitude,
    mode = "shortest"
) => {
    const costColumn = mode === "fastest"
        ? "time_cost"
        : "cost";

    const reverseCostColumn = mode === "fastest"
        ? "reverse_time_cost"
        : "reverse_cost";

    // 1. Find nearest start vertex

    const startVertex = await findNearestVertex(
        startLongitude,
        startLatitude
    );

    // 2. Find nearest destination vertex

    const endVertex = await findNearestVertex(
        endLongitude,
        endLatitude
    );

    // 3. Execute YEN

    const routeQuery = `
        WITH path AS (

            SELECT *
                FROM pgr_KSP(
                    'SELECT
                        road_id AS id,
                        source,
                        target,
                        ${costColumn} AS cost,
                        ${reverseCostColumn} AS reverse_cost
                    FROM roads
                    WHERE ${costColumn} > 0',
                    $1::BIGINT,
                    $2::BIGINT,
                    3,
                    directed := true
                )
        ),

        route_edges AS (

            SELECT
                p.path_seq,
                p.node,
                p.edge,
                r.source,
                r.target,
                r.geom,
                p.cost

            FROM path p

            JOIN roads r
                ON r.road_id = p.edge

            WHERE p.edge <> -1

        ),

        oriented_edges AS (

            SELECT
                path_seq,

                CASE
                    WHEN source = node
                    THEN geom
                    ELSE ST_Reverse(geom)
                END AS geom,

                cost

            FROM route_edges

        )

        SELECT
            ST_AsGeoJSON(
                ST_MakeLine(
                    geom ORDER BY path_seq
                )
            ) AS geometry,

            SUM(cost) AS total_cost,

            COUNT(*) AS total_edges

        FROM oriented_edges;
    `;

    const routeResult = await pool.query(
        routeQuery,
        [
            startVertex.id,
            endVertex.id
        ]
    );

    const route = routeResult.rows[0];


    // 4. Check route availability

    if (!route || !route.geometry) {
        throw new Error("No route found between locations");
    }

    const routes = result.routes.map((route, index) => ({
    route_id: index + 1,

    label: route.routeLabels,

    distance_meters: route.distanceMeters,

    duration: route.duration,

    encoded_polyline: route.polyline.encodedPolyline
    }));

    // 5. Return route information

    return {
    start_vertex: startVertex.id,
    end_vertex: endVertex.id,

    total_routes: routes.length,

    routes: routes.map((route, index) => ({
        route_id: index + 1,

        label: index === 0
            ? "FASTEST"
            : "ALTERNATIVE",

        total_cost: Number(route.total_cost),

        cost_unit: mode === "fastest"
            ? "seconds"
            : "meters",

        total_edges: Number(route.total_edges),

        geometry: JSON.parse(route.geometry)
    }))
    };
    


};