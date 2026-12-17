package com.bagus.jelajahkampus

import android.os.Bundle
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import com.google.android.material.floatingactionbutton.FloatingActionButton
import org.maplibre.android.MapLibre
import org.maplibre.android.camera.CameraPosition
import org.maplibre.android.camera.CameraUpdateFactory
import org.maplibre.android.geometry.LatLng
import org.maplibre.android.maps.MapLibreMap
import org.maplibre.android.maps.MapView
import org.maplibre.android.maps.Style
import java.util.Locale

class MainActivity : AppCompatActivity() {

    private lateinit var mapView: MapView
    private var mapLibreMap: MapLibreMap? = null

    private val campusCenter = LatLng(-6.873335, 107.57597)
    private val defaultZoom = 17.0

    private val styleJson = """
        {
          "version": 8,
          "name": "Jelajah Kampus VMT",
          "sources": {
            "osm": {
              "type": "raster",
              "tiles": ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
              "tileSize": 256,
              "attribution": "© OpenStreetMap contributors"
            },
            "kampus_vmt": {
              "type": "vector",
              "tiles": ["https://bagus0630.github.io/geojson/tiles/{z}/{x}/{y}.pbf"],
              "minzoom": 0,
              "maxzoom": 20,
              "bounds": [107.574767, -6.874753, 107.577172, -6.871916]
            }
          },
          "layers": [
            {
              "id": "osm-basemap",
              "type": "raster",
              "source": "osm"
            },
            {
              "id": "kampus-buildings-fill",
              "type": "fill",
              "source": "kampus_vmt",
              "source-layer": "kampus",
              "filter": ["==", ["geometry-type"], "Polygon"],
              "paint": {
                "fill-color": ["coalesce", ["get", "fill"], "#3b82f6"],
                "fill-opacity": 0.72
              }
            },
            {
              "id": "kampus-buildings-outline",
              "type": "line",
              "source": "kampus_vmt",
              "source-layer": "kampus",
              "filter": ["==", ["geometry-type"], "Polygon"],
              "paint": {
                "line-color": "#ffffff",
                "line-width": 1.6
              }
            },
            {
              "id": "kampus-roads",
              "type": "line",
              "source": "kampus_vmt",
              "source-layer": "kampus",
              "filter": ["==", ["geometry-type"], "LineString"],
              "layout": {
                "line-cap": "round",
                "line-join": "round"
              },
              "paint": {
                "line-color": "#b45309",
                "line-width": 3.0
              }
            },
            {
              "id": "kampus-points",
              "type": "circle",
              "source": "kampus_vmt",
              "source-layer": "kampus",
              "filter": ["==", ["geometry-type"], "Point"],
              "paint": {
                "circle-radius": 4.5,
                "circle-color": "#1d4ed8",
                "circle-stroke-color": "#ffffff",
                "circle-stroke-width": 1.5
              }
            }
          ]
        }
    """.trimIndent()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        MapLibre.getInstance(this)
        setContentView(R.layout.activity_main)

        val tvZoomStatus = findViewById<TextView>(R.id.tvZoomStatus)
        val tvFeatureTitle = findViewById<TextView>(R.id.tvFeatureTitle)
        val tvFeatureDesc = findViewById<TextView>(R.id.tvFeatureDesc)
        val fabRecenter = findViewById<FloatingActionButton>(R.id.fabRecenter)

        mapView = findViewById(R.id.mapView)
        mapView.onCreate(savedInstanceState)

        mapView.getMapAsync { map ->
            mapLibreMap = map
            map.cameraPosition = CameraPosition.Builder()
                .target(campusCenter)
                .zoom(defaultZoom)
                .build()

            map.setStyle(Style.Builder().fromJson(styleJson)) {
                tvZoomStatus.text = String.format(
                    Locale.US,
                    "VMT GitHub Pages · Zoom %.1f",
                    map.cameraPosition.zoom
                )
            }

            map.addOnCameraIdleListener {
                tvZoomStatus.text = String.format(
                    Locale.US,
                    "VMT GitHub Pages · Zoom %.1f",
                    map.cameraPosition.zoom
                )
            }

            map.addOnMapClickListener { point ->
                val screenPoint = map.projection.toScreenLocation(point)
                val features = map.queryRenderedFeatures(
                    screenPoint,
                    "kampus-buildings-fill",
                    "kampus-roads",
                    "kampus-points"
                )
                val feature = features.firstOrNull()
                if (feature != null) {
                    val nama = feature.getStringProperty("nama")
                        ?.takeIf { it.isNotBlank() }
                        ?: feature.getStringProperty("Gedung")
                        ?.takeIf { it.isNotBlank() }
                        ?: "Fitur Kampus"
                    val kategori = feature.getStringProperty("kategori").orEmpty()
                    val deskripsi = feature.getStringProperty("deskripsi").orEmpty()

                    tvFeatureTitle.text = if (kategori.isNotBlank()) "$nama · $kategori" else nama
                    tvFeatureDesc.text = deskripsi.ifBlank { "Data berasal dari Vector Map Tile (.pbf)" }
                    true
                } else {
                    false
                }
            }
        }

        fabRecenter.setOnClickListener {
            mapLibreMap?.animateCamera(
                CameraUpdateFactory.newLatLngZoom(campusCenter, defaultZoom)
            )
        }
    }

    override fun onStart() {
        super.onStart()
        mapView.onStart()
    }

    override fun onResume() {
        super.onResume()
        mapView.onResume()
    }

    override fun onPause() {
        super.onPause()
        mapView.onPause()
    }

    override fun onStop() {
        super.onStop()
        mapView.onStop()
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        mapView.onSaveInstanceState(outState)
    }

    override fun onLowMemory() {
        super.onLowMemory()
        mapView.onLowMemory()
    }

    override fun onDestroy() {
        super.onDestroy()
        mapView.onDestroy()
    }
}
