import { useState, useEffect, useRef} from "react";
import { searchPlaces, searchPlacesByCategory } from "./services/searchService";
import { getNavigationRoute } from "./services/navigationService";
import { GeoJSON } from "react-leaflet";

import {getRoadGeometryByName} from "./services/roadService";
import "leaflet/dist/leaflet.css";
import "./App.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

import L from "leaflet";

import {
  MapContainer,
  TileLayer,
  Marker,
  Polyline,
  Pane,
  ZoomControl,
  Popup,
  useMap,
  useMapEvents
} from "react-leaflet";

import {
  MapPin,
  Search,
  Mic,
  Utensils,
  ShoppingBag,
  Trees,
  Landmark,
  Navigation,
  Car,
  Bike,
  Footprints,
  Clock3,
  Route,
  LocateFixed
} from "lucide-react";


function MapEvents() {
  useMapEvents({});
  return null;
}

function MapController({ position, roadGeometry }) {

    const map = useMap();

    // Fokus ke lokasi tujuan atau pengguna
    useEffect(() => {

        if (position) {

            map.flyTo(position, 16, {
                duration: 1.2
            });

        }

    }, [position, map]);

    // Fokus ke seluruh geometri jalan
    useEffect(() => {

        if (!roadGeometry) return;

        const geoJsonLayer = L.geoJSON(roadGeometry);
        const bounds = geoJsonLayer.getBounds();

        if (bounds.isValid()) {

            map.flyToBounds(bounds, {
                padding: [60, 60],
                maxZoom: 17,
                duration: 1.2
            });

        }

    }, [roadGeometry, map]);

    return null;
}

function FitCategoryMarkers({ places }) {

    const map = useMap();

    useEffect(() => {

        if (!places || places.length === 0) return;

        const coordinates = places
            .map(place => [
                Number(place.latitude),
                Number(place.longitude)
            ])
            .filter(([lat, lng]) => lat >= 3.50 && lat <= 3.68 && lng >= 98.60 && lng <= 98.75);

        if (coordinates.length === 0) return;

        const bounds = L.latLngBounds(coordinates);

        if (bounds.isValid()) {

            map.flyToBounds(bounds, {
                padding: [50, 50],
                minZoom: 12,
                maxZoom: 15,
                duration: 1.2
            });

        }

    }, [places, map]);

    return null;
}

// =================================
// CUSTOM MAP MARKERS
// =================================

const userLocationIcon = L.divIcon({
  className: "user-location-marker",
  html: `
    <div class="user-location-dot">
      <div class="user-location-pulse"></div>
    </div>
  `,
  iconSize: [24, 24],
  iconAnchor: [12, 12]
});

const destinationIcon = L.divIcon({
  className: "destination-marker",
  html: `
    <div class="destination-pin">
      <div class="destination-pin-inner">
        <div class="destination-pin-dot"></div>
      </div>
    </div>
  `,
  iconSize: [40, 48],
  iconAnchor: [20, 48]
});

function App() {

  const [userLocation, setUserLocation] = useState(null);
  const [editingStart, setEditingStart] = useState(false);
  const [customStartQuery, setCustomStartQuery] = useState("");
  const [customStartName, setCustomStartName] = useState(null);
  const [customStartResults, setCustomStartResults] = useState([]);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiInput, setAiInput] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiMessages, setAiMessages] = useState([
    { role: "ai", text: "Halo! Saya MedanMaps AI. Tanyakan rute tercepat, tempat makan, atau lokasi di Medan." }
  ]);
  const [activeCategory, setActiveCategory] = useState(null);
  const [searchFocused, setSearchFocused] = useState(false);
  const [hasSearched, setHasSearched] = useState(false);
  const [recentSearches, setRecentSearches] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("medanmaps_recent") || "[]");
    } catch {
      return [];
    }
  });
  const [destination, setDestination] = useState(null);

  const [route, setRoute] = useState(null);
  const [selectedRouteIndex, setSelectedRouteIndex] = useState(0);

  const [mode, setMode] = useState("DRIVE");

  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState(
    "Aktifkan GPS untuk memulai navigasi"
  );

  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searchLoading, setSearchLoading] = useState(false);

  // Untuk mengontrol request pencarian
  const searchRequestId = useRef(0);
  const searchTimeout = useRef(null);
  const searchAbortController = useRef(null);

  const [categoryResults, setCategoryResults] = useState([]);
  const [loadingCategory, setLoadingCategory] = useState(false);

  // Untuk detail jalan
  const [selectedRoad, setSelectedRoad] = useState(null);
  const [roadDetailLoading, setRoadDetailLoading] = useState(false);

  // Untuk geometry jalan
  const [selectedRoadGeometry, setSelectedRoadGeometry] = useState(null);
  const [roadGeometryLoading, setRoadGeometryLoading] = useState(false);

  const [selectedPlace, setSelectedPlace] = useState(null);
    // =================================
    // SEARCH CLEANUP
    // =================================

  useEffect(() => {
      return () => {
          clearTimeout(searchTimeout.current);

          if (searchAbortController.current) {
              searchAbortController.current.abort();
          }
          searchRequestId.current++;
      };
  }, []);
// =================================
// SEARCH PLACES - STABLE SEARCH
// =================================

  const handleSearch = (value) => {

      setSearchQuery(value);
      setCategoryResults([]);

      clearTimeout(searchTimeout.current);

      // Batalkan request sebelumnya
      if (searchAbortController.current) {
          searchAbortController.current.abort();
      }

      const requestId = ++searchRequestId.current;
      const query = value.trim();

      if (query.length < 2) {
          setSearchResults([]);
          setSearchLoading(false);
          return;
      }

      setSearchLoading(true);

      searchTimeout.current = setTimeout(async () => {

          const controller = new AbortController();
          searchAbortController.current = controller;

          try {

              const results = await searchPlaces(
                  query,
                  controller.signal
              );

              if (requestId !== searchRequestId.current) return;

              setSearchResults(results);

          } catch (error) {

              if (error.name === "AbortError") return;

              if (requestId !== searchRequestId.current) return;

              console.error("Search Error:", error);
              setSearchResults([]);

          } finally {

              if (requestId === searchRequestId.current) {
                  setSearchLoading(false);
                  searchAbortController.current = null;
              }

          }

      }, 400);

  };
// =================================
// SEARCH BY CATEGORY
// =================================

  const handleCategoryClick = async (categoryName, categoryIds) => {
      setSearchQuery(categoryName);
      setLoadingCategory(true);

      setRoute(null);
      setDestination(null);
      setSelectedRoadGeometry(null);
      setSelectedRoad(null);

      // Hapus hasil kategori sebelumnya
      setCategoryResults([]);

      try {
          const responses = await Promise.all(
              categoryIds.map(id => searchPlacesByCategory(id, 1000))
          );

          const allResults = responses.flat();

          // Hilangkan duplikasi
          const uniqueResults = Array.from(
              new Map(
                  allResults.map((place, index) => {
                      const key = place.place_id ??
                          `${place.osm_type}-${place.osm_id ?? index}`;

                      return [key, place];
                  })
              ).values()
          );

          // Pastikan koordinat valid
          const validResults = uniqueResults.filter(place =>
              Number.isFinite(Number(place.latitude)) &&
              Number.isFinite(Number(place.longitude))
          );

          // Isi dropdown dan marker peta
          setSearchResults(validResults);
          setCategoryResults(validResults);

          setMessage(
              `${validResults.length} tempat ditemukan untuk ${categoryName}`
          );

      } catch (error) {
          console.error("Category search error:", error);
          setSearchResults([]);
          setCategoryResults([]);
          setMessage("Gagal mengambil data kategori.");
      } finally {
          setLoadingCategory(false);
      }
  };


  const handleCategoryMarkerClick = (place) => {
      setSelectedPlace(place);

      setDestination({
          name: place.place_name,
          latitude: Number(place.latitude),
          longitude: Number(place.longitude)
      });

      setRoute(null);
      setMessage(`Destinasi dipilih: ${place.place_name}`);
  };
  // =================================
  // SELECT SEARCH RESULT
  // =================================

  const selectSearchResult = async (place) => {

      setSearchQuery(place.place_name);
      setSearchResults([]);
      setSearchFocused(false);
      setRecentSearches((prev) => {
        const filtered = prev.filter((p) => p.place_name !== place.place_name);
        const updated = [place, ...filtered].slice(0, 5);
        try { localStorage.setItem("medanmaps_recent", JSON.stringify(updated)); } catch {}
        return updated;
      });
      setRoute(null);

      setSelectedRoadGeometry(null);
      setSelectedRoad(null);

      setCategoryResults([]);

      // =================================
      // JIKA HASIL PENCARIAN ADALAH JALAN
      // =================================

      if (
          Number(place.category_id) === 22 ||
          Number(place.category_id) === 21
      ) {

          const latitude = Number(place.latitude);
          const longitude = Number(place.longitude);

          if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
              setMessage("Koordinat jalan tidak valid");
              return;
          }

          try {

              setRoadGeometryLoading(true);

              // Simpan jalan sebagai tujuan navigasi
              setDestination({
                  name: place.place_name,
                  latitude,
                  longitude
              });

              setRoute(null);
              setSelectedRouteIndex(0);

              setMessage(`Memuat geometri ${place.place_name}...`);

              const geometry = await getRoadGeometryByName(
                  place.place_name
              );

              setSelectedRoadGeometry(geometry);

              const properties = geometry.features?.[0]?.properties;

              if (properties) {
                  setSelectedRoad(properties);
              }

              setMessage(
                  `Jalan ${place.place_name} berhasil ditampilkan. Aktifkan GPS untuk menghitung rute.`
              );

          } catch (error) {

              console.error("Road geometry error:", error);
              setMessage(error.message);

          } finally {

              setRoadGeometryLoading(false);

          }

          return;
      }

      // =================================
      // JIKA HASIL PENCARIAN TEMPAT BIASA
      // =================================

      const latitude = Number(place.latitude);
      const longitude = Number(place.longitude);

      if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
          setMessage("Koordinat tempat tidak valid");
          return;
      }

      setDestination({
          name: place.place_name,
          latitude,
          longitude
      });

      setRoute(null);
      setSelectedRouteIndex(0);

      setMessage(
          `Tujuan dipilih: ${place.place_name}. Aktifkan GPS untuk menghitung rute.`
      );

  };
  // =================================
  // GET USER LOCATION
  // =================================

  const getUserLocation = () => {

    if (!navigator.geolocation) {
      setMessage("Browser tidak mendukung GPS");
      return;
    }

    setMessage("Mengambil lokasi GPS...");

    navigator.geolocation.getCurrentPosition(

      (position) => {

        const location = [
          position.coords.latitude,
          position.coords.longitude
        ];

        setUserLocation(location);

        setMessage("Lokasi pengguna berhasil ditemukan");

      },

      (error) => {

        console.error(error);

        setMessage(
          "Tidak dapat mengambil lokasi. Periksa izin GPS browser."
        );

      },

      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0
      }

    );
  
  };

  // =================================
  // SELECT DESTINATION
  // =================================

  const selectDestination = (location) => {

      setDestination({
          name: "Lokasi yang dipilih dari peta",
          latitude: location[0],
          longitude: location[1]
      });

      setRoute(null);

      setMessage("Tujuan dipilih. Silakan hitung rute.");

  };

  // =================================
  // CALCULATE ROUTE
  // =================================
const calculateRoute = async () => {

    if (!destination) {
        setMessage("Pilih tujuan dari kolom pencarian terlebih dahulu");
        return;
    }

    let activeLocation = userLocation;
    if (!activeLocation) {
        if (!navigator.geolocation) {
            setMessage("Browser tidak mendukung GPS");
            return;
        }
        setLoading(true);
        setMessage("Mendeteksi lokasi Anda saat ini...");
        try {
            const pos = await new Promise((resolve, reject) =>
                navigator.geolocation.getCurrentPosition(resolve, reject, {
                    enableHighAccuracy: true,
                    timeout: 10000
                })
            );
            activeLocation = [pos.coords.latitude, pos.coords.longitude];
            setUserLocation(activeLocation);
        } catch {
            setLoading(false);
            setMessage("Gagal mendeteksi lokasi GPS. Izinkan akses lokasi di browser.");
            return;
        }
    }

    try {

        setLoading(true);
        setRoute(null);

        setMessage(`Menghitung rute menuju ${destination.name}...`);

        const result = await getNavigationRoute({

            start_lat: activeLocation[0],
            start_lng: activeLocation[1],

            end_lat: destination.latitude,
            end_lng: destination.longitude,

            travel_mode: mode

        });

        setRoute(result);
        setSelectedRouteIndex(0);

        setMessage(`Rute menuju ${destination.name} berhasil ditemukan`);

    } catch (error) {

        console.error("Calculate Route Error:", error);

        setMessage(error.message);
        setRoute(null);

    } finally {

        setLoading(false);

    }
};

  // =================================
  // CHANGE ROUTE MODE
  // =================================

  const changeMode = (selectedMode) => {

    setMode(selectedMode);

    setRoute(null);

  };

  const availableRoutes = route?.routes || (route ? [route] : []);

  const routePositions = availableRoutes.map((item) =>
    item.geometry?.coordinates?.map(
      ([lng, lat]) => [lat, lng]
    ) || []
  );

  const selectedRoute =
      availableRoutes[selectedRouteIndex] || route;

  const getSuitabilityInfo = (status) => {
      const statusMap = {
          FEASIBLE: {
              label: "Layak Dilalui",
              className: "feasible"
          },
          NARROW_WARNING: {
              label: "Peringatan: Jalan Sempit",
              className: "narrow-warning"
          },
          NOT_FEASIBLE: {
              label: "Tidak Layak Dilalui",
              className: "not-feasible"
          }
      };

      return statusMap[status] || null;
  };
  // PILIH ALTERNATIF RUTE
  const selectAlternativeRoute = (index) => {
      setSelectedRouteIndex(index);
  };

  // =================================
  // FORMAT DISTANCE
  // =================================

  const formatDistance = (meters) => {

    if (!Number.isFinite(meters)) return "--";

    return meters >= 1000
      ? `${(meters / 1000).toFixed(2)} km`
      : `${Math.round(meters)} m`;

  };

  // =================================
  // FORMAT DURATION
  // =================================

  const formatDuration = (seconds) => {
      if (!Number.isFinite(seconds)) return "--";

      if (seconds < 60) {
          return `${Math.round(seconds)} detik`;
      }

      const minutes = Math.round(seconds / 60);

      if (minutes < 60) {
          return `${minutes} menit`;
      }

      const hours = Math.floor(minutes / 60);
      const remaining = minutes % 60;

      return `${hours} jam ${remaining} menit`;
  };

  // =================================
  // FORMAT STEP DURATION
  // =================================

  const formatStepDuration = (duration) => {
    const seconds =
      typeof duration === "number"
        ? duration
        : Number.parseInt(String(duration).replace("s", ""), 10);

    return formatDuration(seconds);
  };

  return (

    <div className="app-container">

        <MapContainer
          center={[3.5952, 98.6722]}
          zoom={14}
          maxZoom={21}
          dragging={true}
          scrollWheelZoom={true}
          touchZoom={true}
          zoomControl={false}
          className="map-container"
          style={{
            height: "100vh",
            width: "100%",
            position: "absolute",
            top: 0,
            left: 0
          }}
        >

          <Pane
            name="selectedRoutePane"
            style={{ zIndex: 650 }}
        />

        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxNativeZoom={19}
          maxZoom={21}
        />

        {selectedRoadGeometry && (
          <GeoJSON
              key={selectedRoadGeometry.features?.[0]?.properties?.road_name}
              data={selectedRoadGeometry}
              style={{
                  color: "#00D4FF",
                  weight: 6,
                  opacity: 0.95
              }}
              eventHandlers={{
                  click: (event) => {
                      event.originalEvent?.stopPropagation();
                  }
              }}
          />
      )}

        <ZoomControl position="bottomright" />

        <MapEvents
          onSelectDestination={selectDestination}
        />

        <MapController
            position={
                destination
                    ? [destination.latitude, destination.longitude]
                    : userLocation
            }
            roadGeometry={selectedRoadGeometry}
        />

                {/* FIT SELURUH MARKER KATEGORI */}
        <FitCategoryMarkers places={categoryResults} />

        {/* MARKER HASIL KATEGORI */}
        {categoryResults.map((place, index) => (
            <Marker
                key={place.place_id || `${place.osm_type}-${place.osm_id || index}`}
                position={[
                    Number(place.latitude),
                    Number(place.longitude)
                ]}
                eventHandlers={{
                    click: () => handleCategoryMarkerClick(place)
                }}
            />
        ))}

        {userLocation && (
          <Marker
            position={userLocation}
            icon={userLocationIcon}
          />
        )}

        {destination && !selectedRoadGeometry &&(
            <Marker
                position={[
                    destination.latitude,
                    destination.longitude
                ]}
                icon={destinationIcon}
            />
        )}

        {routePositions.map((positions, index) => {

            const isSelected = index === selectedRouteIndex;

            if (positions.length === 0) return null;

            return (
                <Polyline
                    key={`route-${index}`}
                    positions={positions}
                    pathOptions={{
                        color: isSelected ? "#368DFF" : "#9CA3AF",
                        weight: isSelected ? 8 : 5,
                        opacity: isSelected ? 1 : 0.65
                    }}
                    eventHandlers={{
                        click: (event) => {
                            L.DomEvent.stopPropagation(event);
                            selectAlternativeRoute(index);
                        }
                    }}
                    bubblingMouseEvents={false}
                    pane={isSelected ? "selectedRoutePane" : "overlayPane"}
                />
            );
        })}


      </MapContainer>

  {selectedRoad && (

    <div className="road-detail-card glass">

        <div className="road-detail-header">

            <div>
                <span>INFORMASI JALAN</span>
                <h2>
                    {selectedRoad?.road_name || "Memuat informasi jalan..."}
                </h2>
            </div>

        <button onClick={() => {
            setSelectedRoad(null);
            setSelectedRoadGeometry(null);
            setRoadDetailLoading(false);
            setRoadGeometryLoading(false);
            setSearchQuery("");
            setSearchResults([]);
        }}>
            ×
        </button>

        </div>

        {roadDetailLoading ? (

            <p>Memuat informasi jalan...</p>

        ) : selectedRoad && (
            <>
                <div className="road-detail-info">

                    <div>
                        <span>Panjang Jalan</span>
                        <strong>
                            {Number(selectedRoad.total_length_m).toFixed(2)} m
                        </strong>
                    </div>
                </div>

            </>

        )}

    </div>

  )}

/* ================================= */
/* PLACE DETAIL CARD */
/* ================================= */

  {selectedPlace && (

      <div className="place-detail-card glass">

          <div className="place-detail-header">

              <div>
                  <span>INFORMASI TEMPAT</span>
                  <h2>{selectedPlace.place_name}</h2>
              </div>

              <button onClick={() => setSelectedPlace(null)}>
                  ×
              </button>

          </div>

          <div className="place-detail-info">

              <div>
                  <span>Kategori</span>
                  <strong>
                      {selectedPlace.category_name ||
                      selectedPlace.category ||
                      "Tidak tersedia"}
                  </strong>
              </div>

              <div>
                  <span>Alamat</span>
                  <strong>
                      {selectedPlace.address || "Tidak tersedia"}
                  </strong>
              </div>

              {selectedPlace.osm_tags?.phone && (
                  <div>
                      <span>Telepon</span>
                      <strong>{selectedPlace.osm_tags.phone}</strong>
                  </div>
              )}

              {selectedPlace.osm_tags?.website && (
                  <div>
                      <span>Website</span>
                      <a
                          href={selectedPlace.osm_tags.website}
                          target="_blank"
                          rel="noopener noreferrer"
                      >
                          Kunjungi Website
                      </a>
                  </div>
              )}

              {selectedPlace.osm_tags?.opening_hours && (
                  <div>
                      <span>Jam Operasional</span>
                      <strong>
                          {selectedPlace.osm_tags.opening_hours}
                      </strong>
                  </div>
              )}

          </div>

      </div>

  )}

      <aside className="sidebar glass">

        <header className="brand">

          <div className="brand-icon">
            <MapPin size={23} />
          </div>

          <div>
            <h1>MedanMaps</h1>
            <span>Explore your city</span>
          </div>

        </header>

        <div className="search-container">

          <div className="search-box">
              <Search size={19} />

              <input
                  type="text"
                  placeholder="Cari tempat, rute, atau lokasi..."
                  value={searchQuery}
                  onFocus={() => { setSearchFocused(true); setHasSearched(false); }}
                  onBlur={() => setTimeout(() => setSearchFocused(false), 200)}
                  onChange={(e) => { setHasSearched(true); handleSearch(e.target.value); }}
              />

              {searchLoading && (
                  <span className="search-loading">...</span>
              )}

              <Mic size={18} />
          </div>

          {searchFocused && searchQuery.trim().length < 2 && recentSearches.length > 0 && (
            <div className="search-results">
              <div style={{ padding: "8px 14px", fontSize: "11px", color: "#94a3b8", fontWeight: 600 }}>
                Terbaru
              </div>
              {recentSearches.map((place, index) => (
                <div
                  key={`recent-${place.place_id || index}`}
                  className="search-result-item"
                  onClick={() => selectSearchResult(place)}
                >
                  <div className="result-icon">
                    <Clock3 size={16} />
                  </div>
                  <div className="result-info">
                    <strong>{place.place_name}</strong>
                    <span>{place.address || "Medan"}</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {hasSearched && searchFocused && searchQuery.trim().length >= 2 && selectedPlace?.place_name !== searchQuery && (
            <div className="search-results">

                {searchLoading && (
                    <div className="search-loading">
                        Mencari tempat...
                    </div>
                )}

                {!searchLoading && searchResults.length === 0 && (
                    <div className="search-empty">
                        Tempat tidak ditemukan
                    </div>
                )}

                {!searchLoading && searchResults.map((place, index) => (
                    <div
                        key={`${place.source}-${place.osm_id || place.place_id || index}`}
                        className="search-result-item"
                        onClick={() => selectSearchResult(place)}
                    >
                        <div className="result-icon">
                            <MapPin size={18} />
                        </div>

                        <div className="result-info">
                            <strong>{place.place_name}</strong>

                            <span>
                                {place.address || place.category_name || place.category || "Tempat"}
                            </span>
                        </div>
                    </div>
                ))}

            </div>
        )}

              </div>

                <section className="category-section">

                  <h2>Kategori & Aktivitas</h2>

              <div className="category-grid">

                <div
                  className="category-item"
                  onClick={() => {
                    setActiveCategory(activeCategory === "Kuliner & Cafe" ? null : "Kuliner & Cafe");
                    handleCategoryClick("Kuliner & Cafe", [1, 2, 3]);
                  }}
                >
                  <div className="category-icon pink">
                    <Utensils size={20} />
                  </div>
                  <span>Kuliner & Cafe</span>
                </div>

                <div
                  className="category-item"
                  onClick={() => {
                    setActiveCategory(activeCategory === "Pusat Belanja" ? null : "Pusat Belanja");
                    handleCategoryClick("Pusat Belanja", [17]);
                  }}
                >
                  <div className="category-icon yellow">
                    <ShoppingBag size={20} />
                  </div>
                  <span>Pusat Belanja</span>
                </div>

                <div
                  className="category-item"
                  onClick={() => {
                    setActiveCategory(activeCategory === "Hiburan & Wisata" ? null : "Hiburan & Wisata");
                    handleCategoryClick("Hiburan & Wisata", [16]);
                  }}
                >
                  <div className="category-icon purple">
                    <Landmark size={20} />
                  </div>
                  <span>Hiburan & Wisata</span>
                </div>

                <div
                  className="category-item"
                  onClick={() => {
                    setActiveCategory(activeCategory === "Taman & Alam" ? null : "Taman & Alam");
                    handleCategoryClick("Taman & Alam", [18]);
                  }}
                >
                  <div className="category-icon green">
                    <Trees size={20} />
                  </div>
                  <span>Taman & Alam</span>
                </div>

                <div
                  className="category-item"
                  onClick={() => {
                    setActiveCategory(activeCategory === "Layanan Umum" ? null : "Layanan Umum");
                    handleCategoryClick("Layanan Umum", [12, 13, 14]);
                  }}
                >
                  <div className="category-icon yellow">
                    <MapPin size={20} />
                  </div>
                  <span>Layanan Umum</span>
                </div>

                <div
                  className="category-item"
                  onClick={() => {
                    setActiveCategory(activeCategory === "Hotel & Ibadah" ? null : "Hotel & Ibadah");
                    handleCategoryClick("Hotel & Ibadah", [19, 20]);
                  }}
                >
                  <div className="category-icon purple">
                    <Landmark size={20} />
                  </div>
                  <span>Hotel & Ibadah</span>
                </div>

              </div>

              {activeCategory && (
                <div style={{ marginTop: "10px", padding: "10px", borderRadius: "12px", background: "rgba(15, 23, 42, 0.55)", border: "1px solid rgba(255,255,255,0.08)" }}>
                  <div style={{ fontSize: "11px", color: "#94a3b8", marginBottom: "8px", fontWeight: 600 }}>
                    Sub-kategori {activeCategory}:
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
                    {({
                      "Kuliner & Cafe": ["Restoran", "Kafe", "Warung", "Bakmi"],
                      "Pusat Belanja": ["Supermarket", "Mall", "Minimarket", "Pasar"],
                      "Hiburan & Wisata": ["Wisata", "Bioskop", "Museum", "Seni"],
                      "Taman & Alam": ["Taman", "Danau", "Hutan Kota", "Ruang Terbuka"],
                      "Layanan Umum": ["SPBU", "Rumah Sakit", "ATM", "Apotek"],
                      "Hotel & Ibadah": ["Hotel", "Masjid", "Gereja", "Vihara"]
                    }[activeCategory] || []).map((sub) => (
                      <button
                        key={sub}
                        type="button"
                        onClick={() => {
                          setSearchFocused(true);
                          handleSearch(sub);
                        }}
                        style={{
                          padding: "5px 10px",
                          borderRadius: "999px",
                          border: "1px solid rgba(255,255,255,0.14)",
                          background: "rgba(30, 41, 59, 0.85)",
                          color: "#e2e8f0",
                          fontSize: "11px",
                          cursor: "pointer"
                        }}
                      >
                        {sub}
                      </button>
                    ))}
                  </div>
                </div>
              )}

        </section>

        {/* ================================= */}
        {/* PLACE DETAIL PANEL */}
        {/* ================================= */}

        {selectedPlace && (
            <section className="place-detail-section">

                <div className="place-detail-header">
                    <div>
                        <span>INFORMASI TEMPAT</span>
                        <h2>{selectedPlace.place_name}</h2>
                    </div>

                    <button onClick={() => setSelectedPlace(null)}>
                        ×
                    </button>
                </div>

                <div className="place-detail-info">

                    <div>
                        <span>Kategori</span>
                        <strong>
                            {selectedPlace.category_name ||
                            selectedPlace.category ||
                            "Tidak tersedia"}
                        </strong>
                    </div>

                    <div>
                        <span>Alamat</span>
                        <strong>
                            {selectedPlace.address || "Tidak tersedia"}
                        </strong>
                    </div>

                    {selectedPlace.osm_tags?.phone && (
                        <div>
                            <span>Telepon</span>
                            <strong>{selectedPlace.osm_tags.phone}</strong>
                        </div>
                    )}

                    {selectedPlace.osm_tags?.website && (
                        <div>
                            <span>Website</span>
                            <a
                                href={selectedPlace.osm_tags.website}
                                target="_blank"
                                rel="noopener noreferrer"
                            >
                                Kunjungi Website
                            </a>
                        </div>
                    )}

                    {selectedPlace.osm_tags?.opening_hours && (
                        <div>
                            <span>Jam Operasional</span>
                            <strong>
                                {selectedPlace.osm_tags.opening_hours}
                            </strong>
                        </div>
                    )}

                </div>

                <button
                    className="calculate-button"
                    onClick={calculateRoute}
                    disabled={loading}
                >
                    {loading ? "Menghitung..." : "Hitung Rute ke Tempat Ini"}
                </button>

            </section>
        )}

        <div className="divider"></div>

        <section className="navigation-section">

          <h2>Rute & Navigasi</h2>

          <div style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            padding: "8px 12px",
            marginBottom: "8px",
            borderRadius: "10px",
            background: "rgba(15, 23, 42, 0.55)",
            border: "1px solid rgba(255,255,255,0.08)",
            fontSize: "12px",
            color: "#e2e8f0"
          }}>
            <span style={{ display: "flex", alignItems: "center", gap: "7px" }}>
              <LocateFixed size={15} color="#60a5fa" />
              <strong>{customStartName || "Lokasi Saat Ini (GPS)"}</strong>
            </span>
            <button
              type="button"
              onClick={() => setEditingStart((v) => !v)}
              style={{
                background: "rgba(37, 99, 235, 0.18)",
                border: "1px solid rgba(59, 130, 246, 0.45)",
                borderRadius: "8px",
                padding: "4px 10px",
                color: "#60a5fa",
                fontSize: "11px",
                fontWeight: 600,
                cursor: "pointer"
              }}
            >
              {editingStart ? "Tutup" : "Ubah Lokasi Saat Ini"}
            </button>
          </div>

          {editingStart && (
            <div style={{ marginBottom: "10px" }}>
              <div style={{ display: "flex", gap: "6px" }}>
                <input
                  type="text"
                  placeholder="Cari lokasi awal (mis. Methodist)..."
                  value={customStartQuery}
                  onChange={async (e) => {
                    const val = e.target.value;
                    setCustomStartQuery(val);
                    if (val.trim().length < 2) {
                      setCustomStartResults([]);
                      return;
                    }
                    try {
                      const res = await fetch(`${API_URL}/search?q=${encodeURIComponent(val.trim())}&limit=6`);
                      const json = await res.json();
                      setCustomStartResults(json?.data || []);
                    } catch {
                      setCustomStartResults([]);
                    }
                  }}
                  style={{
                    flex: 1,
                    padding: "8px 10px",
                    borderRadius: "8px",
                    border: "1px solid rgba(255,255,255,0.15)",
                    background: "rgba(15, 23, 42, 0.8)",
                    color: "#fff",
                    fontSize: "12px"
                  }}
                />
                {customStartName && (
                  <button
                    type="button"
                    onClick={() => {
                      setCustomStartName(null);
                      setUserLocation(null);
                      setCustomStartResults([]);
                      setEditingStart(false);
                    }}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "4px",
                      padding: "6px 10px",
                      borderRadius: "8px",
                      border: "1px solid #3b82f6",
                      background: "rgba(37, 99, 235, 0.22)",
                      color: "#60a5fa",
                      fontSize: "11px",
                      fontWeight: 600,
                      cursor: "pointer"
                    }}
                  >
                    <LocateFixed size={13} />
                    GPS
                  </button>
                )}
              </div>
              {customStartResults.length > 0 && (
                <div style={{
                  marginTop: "6px",
                  maxHeight: "160px",
                  overflowY: "auto",
                  borderRadius: "10px",
                  background: "rgba(15, 23, 42, 0.95)",
                  border: "1px solid rgba(255,255,255,0.12)"
                }}>
                  {customStartResults.map((place, idx) => (
                    <div
                      key={`start-${place.place_id || idx}`}
                      onClick={() => {
                        setUserLocation([Number(place.latitude), Number(place.longitude)]);
                        setCustomStartName(place.place_name);
                        setCustomStartQuery(place.place_name);
                        setCustomStartResults([]);
                        setEditingStart(false);
                        setRoute(null);
                        setMessage(`Lokasi awal: ${place.place_name}`);
                      }}
                      style={{
                        padding: "8px 10px",
                        cursor: "pointer",
                        borderBottom: "1px solid rgba(255,255,255,0.06)",
                        fontSize: "12px",
                        color: "#f8fafc"
                      }}
                    >
                      <div style={{ fontWeight: 600 }}>{place.place_name}</div>
                      <div style={{ fontSize: "11px", color: "#94a3b8" }}>{place.address || "Medan"}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="route-card">

            <div className="route-heading">
              <Route size={19} />
              <span>Rute yang dipilih</span>
              <Navigation size={18} />
            </div>

            <div className="route-placeholder">
              {message}
            </div>

            {selectedRoute?.suitability && 
              selectedRoute.suitability.status !== "UNKNOWN" && (() => {

              
              const suitability = selectedRoute.suitability;
              const statusInfo = getSuitabilityInfo(suitability.status);

              return (
                  <div className="suitability-card">

                      <div className="suitability-heading">
                          <span>Kelayakan Rute</span>

                          <span className="suitability-mode">
                              {suitability.travel_mode === "DRIVE"
                                  ? "Mobil"
                                  : suitability.travel_mode === "TWO_WHEELER"
                                  ? "Motor"
                                  : "Jalan Kaki"}
                          </span>
                      </div>

                      <div className={`suitability-status ${statusInfo.className}`}>
                          <span className="status-dot"></span>
                          {statusInfo.label}
                      </div>

                      <div className="suitability-coverage">
                          <div>
                              <span>Coverage jalan</span>
                              <strong>
                                  {suitability.coverage_percentage}%
                              </strong>
                          </div>

                          <div className="coverage-bar">
                              <div
                                  style={{
                                      width: `${suitability.coverage_percentage}%`
                                  }}
                              />
                          </div>
                      </div>

                      <div className="suitability-footer">
                          {suitability.matched_samples} dari {suitability.total_samples} titik berhasil diperiksa
                      </div>

                  </div>
              );
          })()}

            {availableRoutes.length > 1 && (
                <div className="alternative-routes">
                    <h3>Pilihan Rute</h3>

                    {availableRoutes.map((item, index) => (
                        <button
                            type="button"
                            key={index}
                            className={`alternative-route ${
                                selectedRouteIndex === index ? "active" : ""
                            }`}
                            onClick={() => selectAlternativeRoute(index)}
                        >
                            <div>
                                <strong>
                                    {index === 0
                                        ? "Rute Utama"
                                        : `Rute Alternatif ${index}`}
                                </strong>

                                <span>
                                    {formatDistance(item.distance_meters)}
                                    {" · "}
                                    {formatDuration(item.duration_seconds)}
                                </span>

                          {item.suitability &&
                          item.suitability.status !== "UNKNOWN" && (
                              <div className={`alternative-status ${
                                  getSuitabilityInfo(item.suitability.status).className
                              }`}>
                                  {getSuitabilityInfo(item.suitability.status).label}
                              </div>
                          )}
                            </div>
                        </button>
                    ))}
                </div>
            )}

            <div className="route-modes">
            <button
              className={mode === "DRIVE" ? "active" : ""}
              onClick={() => changeMode("DRIVE")}
            >
              <Car size={16} />
              Mobil
            </button>

            <button
              className={mode === "TWO_WHEELER" ? "active" : ""}
              onClick={() => changeMode("TWO_WHEELER")}
            >
              <Bike size={16} />
              Motor
            </button>

            <button
              className={mode === "WALK" ? "active" : ""}
              onClick={() => changeMode("WALK")}
            >
              <Footprints size={16} />
              Jalan kaki
            </button>

          </div>

            <button
              className="calculate-button"
              onClick={calculateRoute}
              disabled={loading}
            >
              {loading ? "Menghitung..." : "Hitung Rute"}
            </button>

            {/* ================================= */}
            {/* ROUTE DIRECTIONS */}
            {/* ================================= */}

            {selectedRoute?.steps?.length > 0 && (
              <div className="route-directions" style={{ marginTop: "14px", width: "100%" }}>

                <div className="directions-heading">
                  <Navigation size={17} />
                  <span>Petunjuk Arah</span>
                  <span className="directions-count">
                    {selectedRoute.steps.length} langkah
                  </span>
                </div>

                <div className="directions-list">

                  {selectedRoute.steps.map((step, index) => {
                    const raw = (step.instruction || "").toLowerCase();
                    let arrow = "↑";
                    if (raw.includes("arrive")) arrow = "📍";
                    else if (raw.includes("roundabout") || raw.includes("rotary")) arrow = "⟲";
                    else if (raw.includes("left")) arrow = "↰";
                    else if (raw.includes("right")) arrow = "↱";
                    else if (raw.includes("turn")) arrow = "↱";

                    const translated = (step.instruction || "Lanjutkan perjalanan")
                      .replace(/^depart\s*(left|right|straight|slight left|slight right)?\s*/i, "Ambil arah menuju ")
                      .replace(/^turn\s+left\s*/i, "Belok kiri ke ")
                      .replace(/^turn\s+right\s*/i, "Belok kanan ke ")
                      .replace(/^turn\s+slight left\s*/i, "Belok sedikit ke kiri ke ")
                      .replace(/^turn\s+slight right\s*/i, "Belok sedikit ke kanan ke ")
                      .replace(/^turn\s*/i, "Belok ke ")
                      .replace(/^new name\s*(left|right|straight)?\s*/i, "Lanjutkan ke ")
                      .replace(/^continue\s*(left|right|straight)?\s*/i, "Lurus di ")
                      .replace(/^fork\s*(left|right)?\s*/i, "Ambil percabangan ke ")
                      .replace(/^end of road\s*(left|right)?\s*/i, "Di ujung jalan, belok ke ")
                      .replace(/^roundabout\s*(left|right)?\s*/i, "Masuk bundaran menuju ")
                      .replace(/^arrive$/i, "Tiba di tujuan");

                    return (
                      <div className="direction-item" key={index} style={{ borderBottom: "1px solid rgba(255,255,255,0.06)", paddingBottom: "8px" }}>

                        <div style={{ fontSize: "18px", width: "26px", textAlign: "center", color: "#60a5fa", flexShrink: 0 }}>
                          {arrow}
                        </div>

                        <div className="direction-info">

                          <strong>{translated}</strong>

                          <span>
                            {formatDistance(step.distance_meters)}
                            {" · "}
                            {formatStepDuration(step.duration)}
                          </span>

                        </div>

                      </div>
                    );
                  })}

                </div>

              </div>
            )}

          </div>

        </section>

        <div className="sidebar-footer">
          <span>Medan, Indonesia</span>
          <span>© MedanMaps</span>
        </div>

      </aside>

      {/* FLOATING MEDANMAPS AI CHAT */}
      <div style={{ position: "fixed", right: "24px", bottom: "90px", zIndex: 1200 }}>
        {aiOpen && (
          <div style={{
            width: "320px",
            height: "380px",
            background: "rgba(15, 23, 42, 0.95)",
            backdropFilter: "blur(14px)",
            border: "1px solid rgba(255,255,255,0.14)",
            borderRadius: "16px",
            display: "flex",
            flexDirection: "column",
            marginBottom: "10px",
            boxShadow: "0 12px 32px rgba(0,0,0,0.45)",
            overflow: "hidden"
          }}>
            <div style={{ padding: "12px 14px", borderBottom: "1px solid rgba(255,255,255,0.1)", display: "flex", justifyContent: "space-between", alignItems: "center", color: "#fff", fontWeight: 600, fontSize: "13px" }}>
              <span>✨ MedanMaps AI</span>
              <button onClick={() => setAiOpen(false)} style={{ background: "none", border: "none", color: "#94a3b8", cursor: "pointer", fontSize: "16px" }}>×</button>
            </div>
            <div style={{ flex: 1, overflowY: "auto", padding: "12px", display: "flex", flexDirection: "column", gap: "8px" }}>
              {aiMessages.map((m, i) => (
                <div key={i} style={{
                  alignSelf: m.role === "user" ? "flex-end" : "flex-start",
                  background: m.role === "user" ? "#2563eb" : "rgba(30, 41, 59, 0.9)",
                  color: "#f8fafc",
                  padding: "8px 12px",
                  borderRadius: "12px",
                  fontSize: "12px",
                  maxWidth: "85%",
                  whiteSpace: "pre-wrap"
                }}>
                  {m.text}
                </div>
              ))}
              {aiLoading && <div style={{ fontSize: "11px", color: "#94a3b8" }}>MedanMaps AI sedang mengetik...</div>}
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!aiInput.trim() || aiLoading) return;
                const userMsg = aiInput.trim();
                setAiInput("");
                setAiMessages((prev) => [...prev, { role: "user", text: userMsg }]);
                setAiLoading(true);
                try {
                  const res = await fetch(`${API_URL}/ai/chat`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ message: userMsg })
                  });
                  const json = await res.json();
                  setAiMessages((prev) => [...prev, { role: "ai", text: json?.data?.reply || json?.message || "Maaf, AI tidak merespons." }]);
                  const routeAction = json?.data?.mapActions?.find((a) => a.type === "SHOW_ROUTE" && a.data);
                  if (routeAction) {
                    setRoute(routeAction.data);
                    setSelectedRouteIndex(0);
                    if (routeAction.data.travel_mode) setMode(routeAction.data.travel_mode);
                  }
                } catch {
                  setAiMessages((prev) => [...prev, { role: "ai", text: "Gagal terhubung ke server AI." }]);
                } finally {
                  setAiLoading(false);
                }
              }}
              style={{ display: "flex", gap: "6px", padding: "10px", borderTop: "1px solid rgba(255,255,255,0.1)" }}
            >
              <input
                type="text"
                value={aiInput}
                onChange={(e) => setAiInput(e.target.value)}
                placeholder="Tanya rute atau tempat..."
                style={{ flex: 1, padding: "8px 10px", borderRadius: "10px", border: "1px solid rgba(255,255,255,0.15)", background: "rgba(30,41,59,0.8)", color: "#fff", fontSize: "12px" }}
              />
              <button type="submit" disabled={aiLoading} style={{ padding: "8px 12px", borderRadius: "10px", border: "none", background: "#2563eb", color: "#fff", fontSize: "12px", fontWeight: 600, cursor: "pointer" }}>
                Kirim
              </button>
            </form>
          </div>
        )}
        <button
          onClick={() => setAiOpen((v) => !v)}
          style={{
            padding: "11px 16px",
            borderRadius: "999px",
            border: "1px solid rgba(59, 130, 246, 0.65)",
            background: "rgba(15, 23, 42, 0.9)",
            backdropFilter: "blur(12px)",
            color: "#f8fafc",
            fontWeight: 600,
            fontSize: "13px",
            cursor: "pointer",
            boxShadow: "0 8px 24px rgba(0, 0, 0, 0.35)"
          }}
        >
          ✨ Tanya MedanMaps AI
        </button>
      </div>

      <div className="eta-card glass">

        <div className="eta-label">
          <Clock3 size={16} />
          Estimasi perjalanan
        </div>

        <h2>
          {selectedRoute
            ? formatDuration(selectedRoute.duration_seconds)
            : "-- menit"}
        </h2>

        <span>
          {selectedRoute
            ? formatDistance(selectedRoute.distance_meters)
            : "Menunggu lokasi tujuan"}
        </span>

      </div>

      <div className="transport-panel glass">

      <button
        className={mode === "DRIVE" ? "transport-active" : ""}
        onClick={() => changeMode("DRIVE")}
        title="Mobil"
      >
        <Car size={21} />
      </button>

      <button
        className={mode === "TWO_WHEELER" ? "transport-active" : ""}
        onClick={() => changeMode("TWO_WHEELER")}
        title="Motor"
      >
        <Bike size={21} />
      </button>

      <button
        className={mode === "WALK" ? "transport-active" : ""}
        onClick={() => changeMode("WALK")}
        title="Jalan kaki"
      >
        <Footprints size={21} />
      </button>

    </div>

    </div>

  );

}

export default App;