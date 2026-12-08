import express from "express";

import pool from "../config/database.js";

const router = express.Router();


// ==========================================
// CALCULATE DISTANCE
// GET /api/calculation/distance
// ==========================================

router.get("/distance", async (req, res) => {

    try {

        const {
            origin_lat,
            origin_lng,
            destination_lat,
            destination_lng
        } = req.query;

        const coordinates = [
            origin_lat,
            origin_lng,
            destination_lat,
            destination_lng
        ];

        if (coordinates.some(value => value === undefined)) {

            return res.status(400).json({
                success: false,
                message: "All coordinates are required"

            });

        }

        const [
            originLat,
            originLng,
            destinationLat,
            destinationLng
        ] = coordinates.map(Number);

        if (
            ![originLat, originLng, destinationLat, destinationLng]
                .every(Number.isFinite) ||

            Math.abs(originLat) > 90 ||
            Math.abs(destinationLat) > 90 ||
            Math.abs(originLng) > 180 ||
            Math.abs(destinationLng) > 180
        ) {

            return res.status(400).json({
                success: false,
                message: "Invalid coordinates"

            });

        }

        const sql = `

            SELECT
                ST_Distance(
                    ST_SetSRID(
                        ST_MakePoint($1, $2),
                        4326
                    )::geography,
                    ST_SetSRID(
                        ST_MakePoint($3, $4),
                        4326
                    )::geography
                ) AS distance_meters

        `;

        const result = await pool.query(sql, [

            originLng,
            originLat,

            destinationLng,
            destinationLat

        ]);

        const distance = Number(
            result.rows[0].distance_meters
        );

        return res.json({
            success: true,
            calculation: {
                distance_meters: distance,
                distance_kilometers: distance / 1000

            }

        });

    } catch (error) {

        console.error("Distance Calculation Error:", error);

        return res.status(500).json({
            success: false,
            message: "Distance calculation failed"

        });

    }

});


// ==========================================
// CALCULATE ROAD LENGTH
// GET /api/calculation/road/:id
// ==========================================

router.get("/road/:id", async (req, res) => {

    try {
        const { id } = req.params;
        if (!/^\d+$/.test(id)) {
            return res.status(400).json({
                success: false,
                message: "Invalid road ID"
            });
        }

        const sql = `

            SELECT
                road_id,
                road_name,
                road_type,
                ST_Length(
                    geom::geography
                ) AS length_meters
            FROM roads
            WHERE road_id = $1

        `;

        const result = await pool.query(sql, [id]);

        if (result.rows.length === 0) {

            return res.status(404).json({
                success: false,
                message: "Road not found"

            });

        }

        const road = result.rows[0];

        return res.json({
            success: true,
            data: {
                ...road,
                length_meters: Number(road.length_meters),
                length_kilometers:
                    Number(road.length_meters) / 1000

            }

        });

    } catch (error) {

        console.error("Road Calculation Error:", error);

        return res.status(500).json({
            success: false,
            message: "Road calculation failed"

        });

    }

});

export default router;