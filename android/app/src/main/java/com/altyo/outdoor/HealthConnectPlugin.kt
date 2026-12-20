package com.altyo.outdoor

import android.os.Build
import androidx.activity.result.ActivityResultLauncher
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.health.connect.client.contracts.ExerciseRouteRequestContract
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.DistanceRecord
import androidx.health.connect.client.records.ExerciseRoute
import androidx.health.connect.client.records.ExerciseRouteResult
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.HeartRateRecord
import androidx.health.connect.client.records.HeartRateVariabilityRmssdRecord
import androidx.health.connect.client.records.Record
import androidx.health.connect.client.records.RestingHeartRateRecord
import androidx.health.connect.client.request.AggregateRequest
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import java.time.Instant
import java.time.ZoneId
import java.time.ZoneOffset
import java.time.temporal.ChronoUnit
import kotlin.reflect.KClass

/**
 * Lecture Health Connect (Samsung Health, Fitbit, Pixel Watch… selon ce que chaque appli y écrit).
 * Les traces GPS écrites par d'autres applis exigent l'accord de l'utilisateur trace par trace
 * (ExerciseRouteRequestContract), et jamais en arrière-plan : documentation Android Health Connect.
 */
@CapacitorPlugin(name = "HealthConnect")
class HealthConnectPlugin : Plugin() {

    private val scope = CoroutineScope(Dispatchers.Main + SupervisorJob())
    private val permissions = setOf(
        HealthPermission.getReadPermission(ExerciseSessionRecord::class),
        HealthPermission.getReadPermission(HeartRateRecord::class),
        HealthPermission.getReadPermission(DistanceRecord::class)
    )
    // Facultatives (état de forme) : demandées avec les autres, mais un refus n'empêche pas la lecture des séances
    private val bioPermissions = setOf(
        HealthPermission.getReadPermission(RestingHeartRateRecord::class),
        HealthPermission.getReadPermission(HeartRateVariabilityRmssdRecord::class)
    )
    private var permissionLauncher: ActivityResultLauncher<Set<String>>? = null
    private var routeLauncher: ActivityResultLauncher<String>? = null
    private var pendingPermissionCall: PluginCall? = null
    private var pendingRouteCall: PluginCall? = null

    // Health Connect n'existe qu'à partir d'Android 9 : rien n'est touché avant (l'appli reste installable dès Android 5.1)
    private fun supported() = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P

    private val client by lazy { HealthConnectClient.getOrCreate(context) }

    override fun load() {
        if (!supported()) return
        // Enregistré pendant onCreate de l'activité, comme l'exige l'API Activity Result
        permissionLauncher = activity.registerForActivityResult(PermissionController.createRequestPermissionResultContract()) { granted ->
            pendingPermissionCall?.resolve(JSObject().put("granted", JSArray(granted)).put("all", granted.containsAll(permissions)))
            pendingPermissionCall = null
        }
        routeLauncher = activity.registerForActivityResult(ExerciseRouteRequestContract()) { route: ExerciseRoute? ->
            pendingRouteCall?.resolve(JSObject().put("route", route?.let { routeToJson(it) }))
            pendingRouteCall = null
        }
    }

    @PluginMethod
    fun availability(call: PluginCall) {
        if (!supported()) return call.resolve(JSObject().put("status", "not_supported"))
        val status = when (HealthConnectClient.getSdkStatus(context)) {
            HealthConnectClient.SDK_AVAILABLE -> "available"
            HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED -> "update_required"
            else -> "not_installed"
        }
        call.resolve(JSObject().put("status", status))
    }

    @PluginMethod
    fun requestAccess(call: PluginCall) { // « requestPermissions » est déjà une méthode de Plugin
        if (!supported()) return call.reject("Health Connect nécessite Android 9 ou plus récent.")
        scope.launch {
            try {
                val granted = client.permissionController.getGrantedPermissions()
                if (granted.containsAll(permissions + bioPermissions)) {
                    call.resolve(JSObject().put("granted", JSArray(granted)).put("all", true))
                } else {
                    pendingPermissionCall = call
                    permissionLauncher!!.launch(permissions + bioPermissions)
                }
            } catch (e: Exception) {
                call.reject("Health Connect indisponible : ${e.message}")
            }
        }
    }

    /** Séances depuis `since` (ISO 8601) : résumé + trace si lisible sans accord supplémentaire. */
    @PluginMethod
    fun readSessions(call: PluginCall) {
        if (!supported()) return call.reject("Health Connect nécessite Android 9 ou plus récent.")
        val since = try { Instant.parse(call.getString("since")) } catch (e: Exception) {
            return call.reject("Paramètre since invalide")
        }
        scope.launch {
            try {
                val out = JSArray()
                var pageToken: String? = null
                do {
                    val res = client.readRecords(
                        ReadRecordsRequest(ExerciseSessionRecord::class, TimeRangeFilter.after(since), pageToken = pageToken)
                    )
                    for (s in res.records) out.put(sessionToJson(s))
                    pageToken = res.pageToken
                } while (pageToken != null)
                call.resolve(JSObject().put("sessions", out))
            } catch (e: SecurityException) {
                call.reject("Autorisations Health Connect manquantes", "NOT_AUTHORIZED")
            } catch (e: Exception) {
                call.reject("Lecture Health Connect impossible : ${e.message}")
            }
        }
    }

    /**
     * FC de repos et HRV (RMSSD) des `days` derniers jours, une ligne par mesure avec sa date locale.
     * Chaque type n'est lu que si l'utilisateur l'a autorisé ; sinon il est simplement absent.
     */
    @PluginMethod
    fun readDailyBiometrics(call: PluginCall) {
        if (!supported()) return call.reject("Health Connect nécessite Android 9 ou plus récent.")
        val days = (call.getInt("days") ?: 31).coerceIn(1, 60).toLong()
        val end = Instant.now()
        val start = end.minus(days, ChronoUnit.DAYS)
        scope.launch {
            try {
                val granted = client.permissionController.getGrantedPermissions()
                val out = JSArray()
                val put = { type: String, time: Instant, offset: ZoneOffset?, value: Number ->
                    val zone = offset ?: ZoneId.systemDefault().rules.getOffset(time)
                    out.put(JSObject().put("type", type).put("date", time.atOffset(zone).toLocalDate().toString()).put("value", value))
                }
                if (HealthPermission.getReadPermission(RestingHeartRateRecord::class) in granted) {
                    for (r in readAll(RestingHeartRateRecord::class, start, end)) put("restingHr", r.time, r.zoneOffset, r.beatsPerMinute)
                }
                if (HealthPermission.getReadPermission(HeartRateVariabilityRmssdRecord::class) in granted) {
                    for (r in readAll(HeartRateVariabilityRmssdRecord::class, start, end)) put("hrv", r.time, r.zoneOffset, r.heartRateVariabilityMillis)
                }
                call.resolve(JSObject().put("readings", out))
            } catch (e: SecurityException) {
                call.reject("Autorisations Health Connect manquantes", "NOT_AUTHORIZED")
            } catch (e: Exception) {
                call.reject("Lecture Health Connect impossible : ${e.message}")
            }
        }
    }

    private suspend fun <T : Record> readAll(type: KClass<T>, start: Instant, end: Instant): List<T> {
        val all = mutableListOf<T>()
        var pageToken: String? = null
        do {
            val res = client.readRecords(ReadRecordsRequest(type, TimeRangeFilter.between(start, end), pageToken = pageToken))
            all += res.records
            pageToken = res.pageToken
        } while (pageToken != null)
        return all
    }

    /** Ouvre la fenêtre Health Connect qui demande l'accord pour la trace d'une séance. */
    @PluginMethod
    fun requestRoute(call: PluginCall) {
        if (!supported()) return call.reject("Health Connect nécessite Android 9 ou plus récent.")
        val id = call.getString("id") ?: return call.reject("id manquant")
        pendingRouteCall = call
        routeLauncher!!.launch(id)
    }

    private suspend fun sessionToJson(s: ExerciseSessionRecord): JSObject {
        val origin = s.metadata.dataOrigin
        val agg = client.aggregate(
            AggregateRequest(
                metrics = setOf(DistanceRecord.DISTANCE_TOTAL, HeartRateRecord.BPM_AVG, HeartRateRecord.BPM_MAX),
                timeRangeFilter = TimeRangeFilter.between(s.startTime, s.endTime),
                dataOriginFilter = setOf(origin) // seulement les mesures de l'appli qui a créé la séance
            )
        )
        val o = JSObject()
            .put("id", s.metadata.id)
            .put("start", s.startTime.toString())
            .put("end", s.endTime.toString())
            .put("exerciseType", s.exerciseType)
            .put("title", s.title)
            .put("origin", origin.packageName)
        agg[DistanceRecord.DISTANCE_TOTAL]?.let { o.put("distanceM", it.inMeters) }
        agg[HeartRateRecord.BPM_AVG]?.let { o.put("avgHr", it) }
        agg[HeartRateRecord.BPM_MAX]?.let { o.put("maxHr", it) }
        when (val r = s.exerciseRouteResult) {
            is ExerciseRouteResult.Data -> o.put("routeStatus", "data").put("route", routeToJson(r.exerciseRoute))
            is ExerciseRouteResult.ConsentRequired -> o.put("routeStatus", "consent_required")
            else -> o.put("routeStatus", "none")
        }
        return o
    }

    private fun routeToJson(route: ExerciseRoute): JSArray {
        val arr = JSArray()
        for (l in route.route) {
            val p = JSObject().put("lat", l.latitude).put("lon", l.longitude).put("time", l.time.toString())
            l.altitude?.let { p.put("ele", it.inMeters) }
            arr.put(p)
        }
        return arr
    }
}
