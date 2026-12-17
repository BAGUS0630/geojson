package com.bagus.jelajahkampus

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationManager
import android.os.Bundle
import android.text.Editable
import android.text.TextWatcher
import android.view.LayoutInflater
import android.view.View
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputMethodManager
import android.widget.EditText
import android.widget.ImageButton
import android.widget.LinearLayout
import android.widget.TextView
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.view.GravityCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.drawerlayout.widget.DrawerLayout
import com.google.android.material.button.MaterialButton
import com.google.android.material.card.MaterialCardView
import com.google.android.material.floatingactionbutton.FloatingActionButton
import com.google.android.material.materialswitch.MaterialSwitch
import org.json.JSONArray
import org.json.JSONObject
import org.maplibre.android.MapLibre
import org.maplibre.android.camera.CameraPosition
import org.maplibre.android.camera.CameraUpdateFactory
import org.maplibre.android.geometry.LatLng
import org.maplibre.android.geometry.LatLngBounds
import org.maplibre.android.maps.MapLibreMap
import org.maplibre.android.maps.MapView
import org.maplibre.android.maps.Style
import org.maplibre.android.style.expressions.Expression
import org.maplibre.android.style.layers.CircleLayer
import org.maplibre.android.style.layers.FillLayer
import org.maplibre.android.style.layers.LineLayer
import org.maplibre.android.style.layers.Property
import org.maplibre.android.style.layers.PropertyFactory
import org.maplibre.android.style.sources.GeoJsonSource
import java.net.HttpURLConnection
import java.net.URL
import java.util.Locale
import kotlin.math.roundToInt

class MainActivity : AppCompatActivity() {

    private data class CampusBuilding(
        val name: String,
        val category: String,
        val description: String,
        val bounds: LatLngBounds,
        val featureJson: String
    )

    private lateinit var drawerLayout: DrawerLayout
    private lateinit var mapView: MapView
    private var mapLibreMap: MapLibreMap? = null

    private lateinit var tvZoomStatus: TextView
    private lateinit var tvFeatureTitle: TextView
    private lateinit var tvFeatureDesc: TextView
    private lateinit var pickBannerCard: MaterialCardView
    private lateinit var tvPickBanner: TextView

    private lateinit var etSearch: EditText
    private lateinit var btnClearSearch: ImageButton
    private lateinit var searchResultsCard: MaterialCardView
    private lateinit var searchResultsList: LinearLayout
    private lateinit var tvBuildingCount: TextView
    private lateinit var tvRoadCount: TextView
    private lateinit var tvStartPoint: TextView
    private lateinit var tvEndPoint: TextView
    private lateinit var btnFindRoute: MaterialButton
    private lateinit var tvRouteMessage: TextView
    private lateinit var tvDrawerExploreTitle: TextView
    private lateinit var tvDrawerExploreCopy: TextView
    private lateinit var tvSidebarStatus: TextView
    private lateinit var switchRoads: MaterialSwitch
    private lateinit var switchBuildings: MaterialSwitch

    private val campusCenter = LatLng(-6.873335, 107.57597)
    private val defaultZoom = 17.0
    private val emptyGeoJson = """{"type":"FeatureCollection","features":[]}"""

    private var buildings: List<CampusBuilding> = emptyList()
    private var roadCount: Int = 0

    private var pickingMode: String? = null
    private var routeStart: LatLng? = null
    private var routeEnd: LatLng? = null
    private var isRouting: Boolean = false

    private val locationPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { grants ->
        val granted = grants[Manifest.permission.ACCESS_FINE_LOCATION] == true ||
            grants[Manifest.permission.ACCESS_COARSE_LOCATION] == true
        if (granted) {
            locateUser()
        } else {
            tvSidebarStatus.text = "Izin lokasi ditolak"
            tvFeatureDesc.text = "Aktifkan izin lokasi di pengaturan untuk memakai Lokasi Saya."
        }
    }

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
        WindowCompat.setDecorFitsSystemWindows(window, false)
        MapLibre.getInstance(this)
        setContentView(R.layout.activity_main)

        bindViews()
        applySystemBarInsets()
        loadCampusGeoJson()
        setupDrawerAndSearch()
        setupRouteControls()
        setupLayerToggles()
        setupBackHandler()

        mapView.onCreate(savedInstanceState)
        mapView.getMapAsync { map ->
            mapLibreMap = map
            map.cameraPosition = CameraPosition.Builder()
                .target(campusCenter)
                .zoom(defaultZoom)
                .build()

            map.setStyle(Style.Builder().fromJson(styleJson)) { style ->
                initOverlayLayers(style)
                applyLayerVisibility(style)
                updateZoomStatus()
            }

            map.addOnCameraIdleListener { updateZoomStatus() }

            map.addOnMapClickListener { point ->
                val mode = pickingMode
                if (mode != null) {
                    pickingMode = null
                    pickBannerCard.visibility = View.GONE
                    setRoutePoint(mode, point)
                    drawerLayout.openDrawer(GravityCompat.START)
                    return@addOnMapClickListener true
                }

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

                    val matched = buildings.firstOrNull {
                        it.name.equals(nama, ignoreCase = true)
                    }
                    if (matched != null) {
                        highlightBuilding(matched)
                    } else {
                        clearBuildingHighlight()
                    }
                    updateFeatureCards(nama, kategori, deskripsi)
                    true
                } else {
                    false
                }
            }
        }
    }

    private fun bindViews() {
        drawerLayout = findViewById(R.id.drawerLayout)
        mapView = findViewById(R.id.mapView)
        tvZoomStatus = findViewById(R.id.tvZoomStatus)
        tvFeatureTitle = findViewById(R.id.tvFeatureTitle)
        tvFeatureDesc = findViewById(R.id.tvFeatureDesc)
        pickBannerCard = findViewById(R.id.pickBannerCard)
        tvPickBanner = findViewById(R.id.tvPickBanner)

        etSearch = findViewById(R.id.etSearch)
        btnClearSearch = findViewById(R.id.btnClearSearch)
        searchResultsCard = findViewById(R.id.searchResultsCard)
        searchResultsList = findViewById(R.id.searchResultsList)
        tvBuildingCount = findViewById(R.id.tvBuildingCount)
        tvRoadCount = findViewById(R.id.tvRoadCount)
        tvStartPoint = findViewById(R.id.tvStartPoint)
        tvEndPoint = findViewById(R.id.tvEndPoint)
        btnFindRoute = findViewById(R.id.btnFindRoute)
        tvRouteMessage = findViewById(R.id.tvRouteMessage)
        tvDrawerExploreTitle = findViewById(R.id.tvDrawerExploreTitle)
        tvDrawerExploreCopy = findViewById(R.id.tvDrawerExploreCopy)
        tvSidebarStatus = findViewById(R.id.tvSidebarStatus)
        switchRoads = findViewById(R.id.switchRoads)
        switchBuildings = findViewById(R.id.switchBuildings)
    }

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density).roundToInt()

    private fun applySystemBarInsets() {
        val topBar = findViewById<View>(R.id.topBarContainer)
        val bottomBar = findViewById<View>(R.id.bottomBarContainer)
        val leftDrawer = findViewById<View>(R.id.leftDrawer)

        ViewCompat.setOnApplyWindowInsetsListener(drawerLayout) { _, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars())
            topBar.setPadding(dp(12), bars.top + dp(10), dp(12), 0)
            bottomBar.setPadding(dp(12), 0, dp(12), bars.bottom + dp(12))
            leftDrawer.setPadding(0, bars.top, 0, bars.bottom)
            insets
        }
    }

    private fun loadCampusGeoJson() {
        try {
            val raw = assets.open("Mapspedia.geojson").bufferedReader().use { it.readText() }
            val root = JSONObject(raw)
            val features = root.optJSONArray("features") ?: JSONArray()
            val parsedBuildings = mutableListOf<CampusBuilding>()
            var roads = 0

            for (i in 0 until features.length()) {
                val feat = features.optJSONObject(i) ?: continue
                val geom = feat.optJSONObject("geometry") ?: continue
                val type = geom.optString("type")
                val props = feat.optJSONObject("properties") ?: JSONObject()

                if (type == "LineString") {
                    roads++
                } else if (type == "Polygon") {
                    val name = props.optString("nama").ifBlank { props.optString("Gedung") }.trim()
                    if (name.isEmpty()) continue
                    val rings = geom.optJSONArray("coordinates") ?: continue
                    val outerRing = rings.optJSONArray(0) ?: continue
                    if (outerRing.length() < 3) continue
                    val boundsBuilder = LatLngBounds.Builder()
                    for (p in 0 until outerRing.length()) {
                        val coord = outerRing.optJSONArray(p) ?: continue
                        boundsBuilder.include(LatLng(coord.getDouble(1), coord.getDouble(0)))
                    }
                    parsedBuildings.add(
                        CampusBuilding(
                            name = name,
                            category = props.optString("kategori", "Gedung kampus"),
                            description = props.optString("deskripsi", "Gedung di area kampus."),
                            bounds = boundsBuilder.build(),
                            featureJson = feat.toString()
                        )
                    )
                }
            }

            buildings = parsedBuildings
            roadCount = roads
            tvBuildingCount.text = "${buildings.size} gedung"
            tvRoadCount.text = "$roadCount jalur kampus"
            tvSidebarStatus.text = "Peta kampus siap dijelajahi"
        } catch (e: Exception) {
            tvBuildingCount.text = "Data tidak tersedia"
            tvRoadCount.text = "-"
            tvSidebarStatus.text = "Gagal memuat data GeoJSON lokal"
        }
    }

    private fun setupDrawerAndSearch() {
        findViewById<View>(R.id.btnOpenDrawer).setOnClickListener {
            drawerLayout.openDrawer(GravityCompat.START)
        }
        findViewById<View>(R.id.btnBottomMenu).setOnClickListener {
            drawerLayout.openDrawer(GravityCompat.START)
        }
        findViewById<View>(R.id.btnCloseDrawer).setOnClickListener {
            drawerLayout.closeDrawer(GravityCompat.START)
        }
        val openSearchPanel = View.OnClickListener {
            drawerLayout.openDrawer(GravityCompat.START)
            etSearch.postDelayed({
                etSearch.requestFocus()
                val imm = getSystemService(Context.INPUT_METHOD_SERVICE) as InputMethodManager
                imm.showSoftInput(etSearch, InputMethodManager.SHOW_IMPLICIT)
            }, 220)
        }
        findViewById<View>(R.id.quickSearchTrigger).setOnClickListener(openSearchPanel)
        findViewById<View>(R.id.btnQuickSearchIcon).setOnClickListener(openSearchPanel)

        btnClearSearch.setOnClickListener {
            etSearch.setText("")
            clearBuildingHighlight()
            searchResultsCard.visibility = View.GONE
        }

        etSearch.addTextChangedListener(object : TextWatcher {
            override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) = Unit
            override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) = Unit
            override fun afterTextChanged(s: Editable?) {
                val query = s?.toString()?.trim().orEmpty()
                btnClearSearch.visibility = if (query.isEmpty()) View.GONE else View.VISIBLE
                renderSearchResults(query)
            }
        })

        etSearch.setOnEditorActionListener { _, actionId, _ ->
            if (actionId == EditorInfo.IME_ACTION_SEARCH) {
                val query = etSearch.text?.toString()?.trim().orEmpty()
                val first = searchBuildings(query).firstOrNull()
                if (first != null) {
                    selectBuilding(first)
                }
                true
            } else {
                false
            }
        }

        findViewById<View>(R.id.btnZoomIn).setOnClickListener {
            mapLibreMap?.animateCamera(CameraUpdateFactory.zoomIn())
        }
        findViewById<View>(R.id.btnZoomOut).setOnClickListener {
            mapLibreMap?.animateCamera(CameraUpdateFactory.zoomOut())
        }
        findViewById<FloatingActionButton>(R.id.fabRecenter).setOnClickListener {
            mapLibreMap?.animateCamera(CameraUpdateFactory.newLatLngZoom(campusCenter, defaultZoom))
        }
        findViewById<View>(R.id.btnMyLocation).setOnClickListener {
            requestOrLocateUser()
        }
    }

    private fun searchBuildings(query: String): List<CampusBuilding> {
        if (query.isBlank()) return emptyList()
        val q = query.lowercase(Locale("id", "ID"))
        return buildings.filter {
            it.name.lowercase(Locale("id", "ID")).contains(q) ||
                it.category.lowercase(Locale("id", "ID")).contains(q)
        }.take(7)
    }

    private fun renderSearchResults(query: String) {
        searchResultsList.removeAllViews()
        if (query.isBlank()) {
            searchResultsCard.visibility = View.GONE
            return
        }

        val matches = searchBuildings(query)
        val inflater = LayoutInflater.from(this)

        if (matches.isEmpty()) {
            val emptyView = TextView(this).apply {
                text = "Nama gedung tidak ditemukan."
                setPadding(dp(14), dp(12), dp(14), dp(12))
                setTextColor(0xFF8B95A3.toInt())
                textSize = 12f
            }
            searchResultsList.addView(emptyView)
            searchResultsCard.visibility = View.VISIBLE
            return
        }

        for (building in matches) {
            val row = inflater.inflate(R.layout.item_search_result, searchResultsList, false)
            row.findViewById<TextView>(R.id.tvResultTitle).text = building.name
            row.findViewById<TextView>(R.id.tvResultSub).text = building.category.ifBlank { "Gedung kampus" }
            row.setOnClickListener { selectBuilding(building) }
            searchResultsList.addView(row)
        }
        searchResultsCard.visibility = View.VISIBLE
    }

    private fun selectBuilding(building: CampusBuilding) {
        hideKeyboard()
        etSearch.setText(building.name)
        etSearch.setSelection(building.name.length)
        searchResultsCard.visibility = View.GONE

        if (!switchBuildings.isChecked) {
            switchBuildings.isChecked = true
        }

        highlightBuilding(building)
        updateFeatureCards(building.name, building.category, building.description)
        drawerLayout.closeDrawer(GravityCompat.START)

        mapLibreMap?.animateCamera(
            CameraUpdateFactory.newLatLngBounds(building.bounds, dp(72))
        )
    }

    private fun updateFeatureCards(title: String, category: String, desc: String) {
        val fullTitle = if (category.isNotBlank()) "$title · $category" else title
        val finalDesc = desc.ifBlank { "Data berasal dari Vector Map Tile (.pbf)" }
        tvFeatureTitle.text = fullTitle
        tvFeatureDesc.text = finalDesc
        tvDrawerExploreTitle.text = fullTitle
        tvDrawerExploreCopy.text = finalDesc
    }

    private fun setupRouteControls() {
        findViewById<View>(R.id.btnPickStart).setOnClickListener {
            activatePointPicking("start")
        }
        findViewById<View>(R.id.btnPickEnd).setOnClickListener {
            activatePointPicking("end")
        }
        findViewById<View>(R.id.btnCancelPick).setOnClickListener {
            pickingMode = null
            pickBannerCard.visibility = View.GONE
            tvRouteMessage.text = if (routeStart != null && routeEnd != null) {
                "Titik siap. Tekan Cari rute untuk melihat petunjuk jalan."
            } else {
                "Pilih titik berangkat dan tujuan pada peta."
            }
        }
        findViewById<View>(R.id.btnClearRoute).setOnClickListener {
            clearRoute()
        }
        btnFindRoute.setOnClickListener {
            findRoute()
        }
    }

    private fun activatePointPicking(which: String) {
        pickingMode = which
        val label = if (which == "start") "berangkat (A)" else "tujuan (B)"
        tvPickBanner.text = "Ketuk peta untuk menentukan titik $label"
        pickBannerCard.visibility = View.VISIBLE
        tvRouteMessage.text = "Ketuk peta untuk menentukan titik $label."
        drawerLayout.closeDrawer(GravityCompat.START)
    }

    private fun setRoutePoint(which: String, point: LatLng) {
        val formatted = String.format(Locale.US, "%.5f, %.5f", point.latitude, point.longitude)
        if (which == "start") {
            routeStart = point
            tvStartPoint.text = formatted
            tvSidebarStatus.text = "Titik berangkat (A) ditandai"
        } else {
            routeEnd = point
            tvEndPoint.text = formatted
            tvSidebarStatus.text = "Titik tujuan (B) ditandai"
        }

        clearRouteLineOnly()
        updateRoutePointMarkers()
        btnFindRoute.isEnabled = routeStart != null && routeEnd != null && !isRouting
        tvRouteMessage.text = if (routeStart != null && routeEnd != null) {
            "Titik siap. Tekan Cari rute untuk melihat petunjuk jalan."
        } else {
            "Pilih titik berangkat dan tujuan pada peta."
        }
    }

    private fun clearRoute() {
        pickingMode = null
        pickBannerCard.visibility = View.GONE
        routeStart = null
        routeEnd = null
        isRouting = false
        tvStartPoint.text = "Pilih titik di peta"
        tvEndPoint.text = "Pilih titik di peta"
        btnFindRoute.isEnabled = false
        tvRouteMessage.text = "Pilih titik berangkat dan tujuan pada peta."
        tvSidebarStatus.text = "Titik dan rute dihapus"
        clearRouteLineOnly()
        updateRoutePointMarkers()
    }

    private fun findRoute() {
        val start = routeStart ?: return
        val end = routeEnd ?: return
        if (isRouting) return

        isRouting = true
        btnFindRoute.isEnabled = false
        tvRouteMessage.text = "Sedang mencari rute berkendara…"
        tvSidebarStatus.text = "Menghitung rute OSRM…"

        Thread {
            try {
                val urlStr = String.format(
                    Locale.US,
                    "https://router.project-osrm.org/route/v1/driving/%.6f,%.6f;%.6f,%.6f?overview=full&geometries=geojson&steps=false",
                    start.longitude, start.latitude, end.longitude, end.latitude
                )
                val conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
                    connectTimeout = 10000
                    readTimeout = 10000
                    requestMethod = "GET"
                }
                val code = conn.responseCode
                val body = (if (code in 200..299) conn.inputStream else conn.errorStream)
                    ?.bufferedReader()?.use { it.readText() }.orEmpty()
                conn.disconnect()

                if (code !in 200..299) {
                    throw IllegalStateException("Layanan rute tidak tersedia ($code)")
                }

                val json = JSONObject(body)
                if (json.optString("code") != "Ok") {
                    throw IllegalStateException("Rute berkendara tidak ditemukan.")
                }

                val routeObj = json.getJSONArray("routes").getJSONObject(0)
                val geometry = routeObj.getJSONObject("geometry")
                val coords = geometry.getJSONArray("coordinates")
                val distanceMeters = routeObj.getDouble("distance")
                val durationSeconds = routeObj.getDouble("duration")

                val featureJson = JSONObject().apply {
                    put("type", "FeatureCollection")
                    put("features", JSONArray().put(JSONObject().apply {
                        put("type", "Feature")
                        put("properties", JSONObject())
                        put("geometry", geometry)
                    }))
                }.toString()

                val boundsBuilder = LatLngBounds.Builder().include(start).include(end)
                for (i in 0 until coords.length()) {
                    val pt = coords.getJSONArray(i)
                    boundsBuilder.include(LatLng(pt.getDouble(1), pt.getDouble(0)))
                }
                val routeBounds = boundsBuilder.build()

                val distanceLabel = if (distanceMeters >= 1000.0) {
                    String.format(Locale("id", "ID"), "%.1f km", distanceMeters / 1000.0)
                } else {
                    "${distanceMeters.roundToInt()} m"
                }
                val mins = (durationSeconds / 60.0).roundToInt()
                val durationLabel = if (mins >= 60) {
                    "${mins / 60} jam ${mins % 60} menit"
                } else {
                    "$mins menit"
                }
                val summary = "Rute berkendara · $distanceLabel · sekitar $durationLabel"

                runOnUiThread {
                    isRouting = false
                    btnFindRoute.isEnabled = routeStart != null && routeEnd != null
                    mapLibreMap?.getStyle { style ->
                        style.getSourceAs<GeoJsonSource>("route-source")?.setGeoJson(featureJson)
                    }
                    tvRouteMessage.text = summary
                    tvFeatureTitle.text = "Rute Perjalanan"
                    tvFeatureDesc.text = summary
                    tvSidebarStatus.text = "Rute berhasil ditemukan"
                    drawerLayout.closeDrawer(GravityCompat.START)
                    mapLibreMap?.animateCamera(
                        CameraUpdateFactory.newLatLngBounds(routeBounds, dp(72))
                    )
                }
            } catch (e: Exception) {
                runOnUiThread {
                    isRouting = false
                    btnFindRoute.isEnabled = routeStart != null && routeEnd != null
                    tvRouteMessage.text = e.message ?: "Rute gagal dicari. Periksa koneksi internet."
                    tvSidebarStatus.text = "Gagal mencari rute"
                }
            }
        }.start()
    }

    private fun setupLayerToggles() {
        switchRoads.setOnCheckedChangeListener { _, _ ->
            mapLibreMap?.getStyle { applyLayerVisibility(it) }
        }
        switchBuildings.setOnCheckedChangeListener { _, _ ->
            mapLibreMap?.getStyle { applyLayerVisibility(it) }
        }
    }

    private fun initOverlayLayers(style: Style) {
        style.addSource(GeoJsonSource("selected-building-source", emptyGeoJson))
        style.addLayer(
            FillLayer("selected-building-fill", "selected-building-source").withProperties(
                PropertyFactory.fillColor("#74a7f5"),
                PropertyFactory.fillOpacity(0.7f)
            )
        )
        style.addLayer(
            LineLayer("selected-building-outline", "selected-building-source").withProperties(
                PropertyFactory.lineColor("#2868c7"),
                PropertyFactory.lineWidth(3f),
                PropertyFactory.lineJoin(Property.LINE_JOIN_ROUND)
            )
        )

        style.addSource(GeoJsonSource("route-source", emptyGeoJson))
        style.addLayer(
            LineLayer("route-casing", "route-source").withProperties(
                PropertyFactory.lineColor("#ffffff"),
                PropertyFactory.lineWidth(9f),
                PropertyFactory.lineCap(Property.LINE_CAP_ROUND),
                PropertyFactory.lineJoin(Property.LINE_JOIN_ROUND)
            )
        )
        style.addLayer(
            LineLayer("route-line", "route-source").withProperties(
                PropertyFactory.lineColor("#1c55d9"),
                PropertyFactory.lineWidth(5f),
                PropertyFactory.lineCap(Property.LINE_CAP_ROUND),
                PropertyFactory.lineJoin(Property.LINE_JOIN_ROUND)
            )
        )

        style.addSource(GeoJsonSource("route-points-source", emptyGeoJson))
        style.addLayer(
            CircleLayer("route-point-start", "route-points-source").apply {
                setFilter(Expression.eq(Expression.get("role"), Expression.literal("start")))
                setProperties(
                    PropertyFactory.circleRadius(8f),
                    PropertyFactory.circleColor("#31a875"),
                    PropertyFactory.circleStrokeColor("#ffffff"),
                    PropertyFactory.circleStrokeWidth(3f)
                )
            }
        )
        style.addLayer(
            CircleLayer("route-point-end", "route-points-source").apply {
                setFilter(Expression.eq(Expression.get("role"), Expression.literal("end")))
                setProperties(
                    PropertyFactory.circleRadius(8f),
                    PropertyFactory.circleColor("#df6265"),
                    PropertyFactory.circleStrokeColor("#ffffff"),
                    PropertyFactory.circleStrokeWidth(3f)
                )
            }
        )

        style.addSource(GeoJsonSource("user-location-source", emptyGeoJson))
        style.addLayer(
            CircleLayer("user-location-layer", "user-location-source").withProperties(
                PropertyFactory.circleRadius(8f),
                PropertyFactory.circleColor("#3975dc"),
                PropertyFactory.circleStrokeColor("#ffffff"),
                PropertyFactory.circleStrokeWidth(3f)
            )
        )
    }

    private fun applyLayerVisibility(style: Style) {
        val roadVis = if (switchRoads.isChecked) Property.VISIBLE else Property.NONE
        val bldVis = if (switchBuildings.isChecked) Property.VISIBLE else Property.NONE

        style.getLayer("kampus-roads")?.setProperties(PropertyFactory.visibility(roadVis))
        listOf(
            "kampus-buildings-fill",
            "kampus-buildings-outline",
            "kampus-points",
            "selected-building-fill",
            "selected-building-outline"
        ).forEach { id ->
            style.getLayer(id)?.setProperties(PropertyFactory.visibility(bldVis))
        }
    }

    private fun highlightBuilding(building: CampusBuilding) {
        val json = """{"type":"FeatureCollection","features":[${building.featureJson}]}"""
        mapLibreMap?.getStyle { style ->
            style.getSourceAs<GeoJsonSource>("selected-building-source")?.setGeoJson(json)
        }
    }

    private fun clearBuildingHighlight() {
        mapLibreMap?.getStyle { style ->
            style.getSourceAs<GeoJsonSource>("selected-building-source")?.setGeoJson(emptyGeoJson)
        }
    }

    private fun clearRouteLineOnly() {
        mapLibreMap?.getStyle { style ->
            style.getSourceAs<GeoJsonSource>("route-source")?.setGeoJson(emptyGeoJson)
        }
    }

    private fun updateRoutePointMarkers() {
        val features = JSONArray()
        routeStart?.let {
            features.put(JSONObject().apply {
                put("type", "Feature")
                put("properties", JSONObject().put("role", "start"))
                put("geometry", JSONObject().apply {
                    put("type", "Point")
                    put("coordinates", JSONArray().put(it.longitude).put(it.latitude))
                })
            })
        }
        routeEnd?.let {
            features.put(JSONObject().apply {
                put("type", "Feature")
                put("properties", JSONObject().put("role", "end"))
                put("geometry", JSONObject().apply {
                    put("type", "Point")
                    put("coordinates", JSONArray().put(it.longitude).put(it.latitude))
                })
            })
        }
        val fc = JSONObject().apply {
            put("type", "FeatureCollection")
            put("features", features)
        }.toString()

        mapLibreMap?.getStyle { style ->
            style.getSourceAs<GeoJsonSource>("route-points-source")?.setGeoJson(fc)
        }
    }

    private fun requestOrLocateUser() {
        val fine = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) ==
            PackageManager.PERMISSION_GRANTED
        val coarse = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION) ==
            PackageManager.PERMISSION_GRANTED
        if (fine || coarse) {
            locateUser()
        } else {
            locationPermissionLauncher.launch(
                arrayOf(Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION)
            )
        }
    }

    @SuppressLint("MissingPermission")
    private fun locateUser() {
        val lm = getSystemService(Context.LOCATION_SERVICE) as LocationManager
        val providers = listOf(
            LocationManager.GPS_PROVIDER,
            LocationManager.NETWORK_PROVIDER,
            LocationManager.PASSIVE_PROVIDER
        )
        var best: Location? = null
        for (p in providers) {
            val loc = runCatching { lm.getLastKnownLocation(p) }.getOrNull() ?: continue
            if (best == null || loc.accuracy < best.accuracy) best = loc
        }

        if (best == null) {
            tvSidebarStatus.text = "Lokasi GPS belum tersedia"
            tvFeatureDesc.text = "Pastikan GPS aktif lalu coba ketuk tombol Lokasi Saya lagi."
            return
        }

        val userLatLng = LatLng(best.latitude, best.longitude)
        val fc = """
            {
              "type": "FeatureCollection",
              "features": [{
                "type": "Feature",
                "properties": {},
                "geometry": {
                  "type": "Point",
                  "coordinates": [${userLatLng.longitude}, ${userLatLng.latitude}]
                }
              }]
            }
        """.trimIndent()
        mapLibreMap?.getStyle { style ->
            style.getSourceAs<GeoJsonSource>("user-location-source")?.setGeoJson(fc)
        }
        mapLibreMap?.animateCamera(CameraUpdateFactory.newLatLngZoom(userLatLng, 17.5))
        tvSidebarStatus.text = "Lokasi Anda ditemukan"
    }

    private fun updateZoomStatus() {
        val z = mapLibreMap?.cameraPosition?.zoom ?: defaultZoom
        tvZoomStatus.text = String.format(Locale.US, "VMT GitHub Pages · Zoom %.1f", z)
    }

    private fun hideKeyboard() {
        val imm = getSystemService(Context.INPUT_METHOD_SERVICE) as InputMethodManager
        imm.hideSoftInputFromWindow(etSearch.windowToken, 0)
    }

    private fun setupBackHandler() {
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (drawerLayout.isDrawerOpen(GravityCompat.START)) {
                    drawerLayout.closeDrawer(GravityCompat.START)
                } else {
                    isEnabled = false
                    onBackPressedDispatcher.onBackPressed()
                }
            }
        })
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
