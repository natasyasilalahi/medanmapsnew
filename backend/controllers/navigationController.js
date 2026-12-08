import { findGoogleRoute } from "../services/googleRouteService.js";

import {
    evaluateRouteSuitability
} from "../services/routeSuitabilityService.js";

// ==========================================
// ROUTE PRIORITY
// ==========================================

const getRoutePriority = (status) => {

    const priorities = {
        FEASIBLE: 1,
        NARROW_WARNING: 2,
        UNKNOWN: 3,
        NOT_FEASIBLE: 4
    };

    return priorities[status] ?? 5;

};

// ==========================================
// RANK ROUTES
// ==========================================

const rankRoutes = (routes) => {

    return [...routes].sort((a, b) => {

        const priorityDifference =
            getRoutePriority(a.suitability.status) -
            getRoutePriority(b.suitability.status);

        if (priorityDifference !== 0) {
            return priorityDifference;
        }

        const aRejected =
            a.suitability.not_feasible_samples ?? 0;

        const bRejected =
            b.suitability.not_feasible_samples ?? 0;

        if (aRejected !== bRejected) {
            return aRejected - bRejected;
        }

        return (
            a.duration_seconds -
            b.duration_seconds
        );

    });

};

// ==========================================
// FIND BEST REJECTED ROUTE
// ==========================================

const selectBestRejectedRoute = (routes) => {

    const rejectedRoutes = routes.filter(route =>
        route.suitability?.status === "NOT_FEASIBLE"
    );

    if (rejectedRoutes.length === 0) {
        return null;
    }

    return [...rejectedRoutes].sort((a, b) => {

        const difference =
            a.suitability.not_feasible_samples -
            b.suitability.not_feasible_samples;

        if (difference !== 0) {
            return difference;
        }

        return a.duration_seconds - b.duration_seconds;

    })[0];

};

// ==========================================
// FIND NAVIGATION ROUTE
// POST /api/navigation/route
// ==========================================

export const getRoute = async (req, res) => {

    try {

        const {
            start_lat,
            start_lng,
            end_lat,
            end_lng,
            travel_mode = "DRIVE"
        } = req.body;

        // ==========================================
        // VALIDATE COORDINATES
        // ==========================================

        const coordinates = [
            start_lat,
            start_lng,
            end_lat,
            end_lng
        ];

        if (
            coordinates.some(value =>
                value === undefined ||
                value === null ||
                value === "" ||
                !Number.isFinite(Number(value))
            )
        ) {

            return res.status(400).json({
                success: false,
                message: "All coordinates are required"
            });

        }

        // ==========================================
        // VALIDATE TRAVEL MODE
        // ==========================================

        if (
            !["DRIVE", "TWO_WHEELER", "WALK"]
                .includes(travel_mode)
        ) {

            return res.status(400).json({
                success: false,
                message: "Invalid travel mode"
            });

        }

        const startLatitude = Number(start_lat);
        const startLongitude = Number(start_lng);

        const endLatitude = Number(end_lat);
        const endLongitude = Number(end_lng);

        if (
            Math.abs(startLatitude) > 90 ||
            Math.abs(endLatitude) > 90 ||
            Math.abs(startLongitude) > 180 ||
            Math.abs(endLongitude) > 180
        ) {

            return res.status(400).json({
                success: false,
                message: "Invalid coordinates"
            });

        }

        // ==========================================
        // 1. GET GOOGLE ROUTES
        // ==========================================

        const route = await findGoogleRoute(
            startLongitude,
            startLatitude,
            endLongitude,
            endLatitude,
            travel_mode
        );

        // ==========================================
        // 2. EVALUATE ROUTES
        // ==========================================

        const evaluatedRoutes = await Promise.all(

            route.routes.map(async (item, index) => {

                try {

                    const evaluation =
                        await evaluateRouteSuitability(
                            item.geometry,
                            travel_mode
                        );

                    console.log(
                        `[${travel_mode}] Route ${index + 1}:`,
                        evaluation.status
                    );

                    return {

                        ...item,

                        route_index: index,

                        suitability: evaluation

                    };

                } catch (error) {

                    console.error(
                        `Route ${index + 1} evaluation error:`,
                        error.message
                    );

                    return {

                        ...item,

                        route_index: index,

                        suitability: {

                            travel_mode,

                            status: "UNKNOWN",

                            error: error.message

                        }

                    };

                }

            })

        );

        // ==========================================
        // 3. RANK ROUTES
        // ==========================================

        const rankedRoutes = rankRoutes(evaluatedRoutes);

        // ==========================================
        // 4. SELECT PRIMARY ROUTE
        // ==========================================

        const primaryRoute =
            rankedRoutes.find(route =>
                ["FEASIBLE", "NARROW_WARNING"]
                    .includes(route.suitability.status)
            ) || rankedRoutes[0];

        // ==========================================
        // 5. SELECT REJECTED ALTERNATIVE
        // ==========================================

        const rejectedAlternative =
            selectBestRejectedRoute(evaluatedRoutes);

        // ==========================================
        // 6. UPDATE ROUTE FLAGS
        // ==========================================

        const finalRoutes = rankedRoutes.map(route => ({

            ...route,

            is_primary:
                route.route_id === primaryRoute.route_id

        }));

        // ==========================================
        // 7. RESPONSE
        // ==========================================

        const evaluatedRouteData = {

            travel_mode,

            total_routes: finalRoutes.length,

            primary_route: primaryRoute,

            routes: finalRoutes,

            rejected_alternative: rejectedAlternative,

            // Backward compatibility
            ...primaryRoute,

            total_routes: finalRoutes.length

        };

        return res.status(200).json({

            success: true,

            message: "Route found and evaluated successfully",

            data: evaluatedRouteData

        });

    } catch (error) {

        console.error(
            "Navigation Error:",
            error.message
        );

        return res.status(500).json({

            success: false,

            message: error.message

        });

    }

};