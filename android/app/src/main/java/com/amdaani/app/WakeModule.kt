package com.amdaani.app

import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.*
import com.facebook.react.uimanager.ViewManager
import org.json.JSONArray
import org.json.JSONObject
import org.vosk.Model
import org.vosk.Recognizer
import java.io.File
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicInteger
import java.util.zip.ZipInputStream

class WakePackage : ReactPackage {
    override fun createNativeModules(context: ReactApplicationContext) = listOf<NativeModule>(WakeModule(context))
    override fun createViewManagers(context: ReactApplicationContext) = emptyList<ViewManager<*, *>>()
}

class WakeModule(private val context: ReactApplicationContext) :
    ReactContextBaseJavaModule(context), LifecycleEventListener {
    private val worker = Executors.newSingleThreadExecutor()
    private val generation = AtomicInteger()
    private var model: Model? = null
    @Volatile private var foreground = true
    init { context.addLifecycleEventListener(this) }
    override fun getName() = "AmdaaniWake"

    private fun loadModel(): Model {
        val name = "vosk-model-small-en-us-0.15"
        val folder = File(context.noBackupFilesDir, name)
        val ready = File(folder, ".ready")
        if (!ready.exists()) {
            ZipInputStream(context.assets.open("$name.zip")).use { zip ->
                while (true) {
                    val entry = zip.nextEntry ?: break
                    if (entry.isDirectory) continue
                    val file = File(folder, entry.name.removePrefix("$name/"))
                    require(file.canonicalPath.startsWith(folder.canonicalPath + "/"))
                    file.parentFile?.mkdirs()
                    file.outputStream().use { zip.copyTo(it) }
                }
            }
            ready.createNewFile()
        }
        return Model(folder.absolutePath)
    }

    // Pronunciation hints for the brand, plus navigation vocabulary. Unknown
    // speech must have an alternative to matching one of the wake phrases.
    private val grammar = JSONArray(listOf(
        "ah m danny", "ah m donnie", "am don knee", "arm don knee", "am dani", "arm dani", "am danny", "arm danny", "um danny", "i'm danny", "am donnie",
        "arm donnie", "um donnie", "am done he", "arm done he", "hey", "okay",
        "please open the page", "show me", "go to", "take me to", "new",
        "report", "reports", "sales", "sale", "purchase", "purchases", "stock",
        "g s t", "profit and loss", "this month", "last month", "today", "yesterday",
        "dashboard", "home", "menu", "invoice", "invoices", "items", "item", "list",
        "settings", "wallet", "customers", "orders", "quotations", "transactions",
        "expenses", "add", "product", "products", "help", "[unk]"
    )).toString()

    @ReactMethod fun start(id: Int) {
        val token = generation.incrementAndGet()
        fun active() = foreground && generation.get() == token
        fun emit(kind: String, text: String = "", audio: String? = null) {
            if (active()) context.emitDeviceEvent("AmdaaniSpeech", Arguments.createMap().apply {
                putInt("id", id)
                putString("kind", kind)
                putString("text", text)
                if (audio != null) putString("audio", audio)
            })
        }
        worker.execute {
            try {
                if (!active()) return@execute
                val acoustic = model ?: loadModel().also { model = it }
                if (!active()) return@execute
                val mono = AudioFormat.CHANNEL_IN_MONO
                val pcm = AudioFormat.ENCODING_PCM_16BIT
                val min = AudioRecord.getMinBufferSize(16000, mono, pcm)
                require(min > 0)
                Recognizer(acoustic, 16000f, grammar).use { decoder ->
                    val mic = AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION,
                        16000, mono, pcm, maxOf(min * 2, 16000))
                    try {
                        if (!active()) return@execute
                        mic.startRecording()
                        check(mic.recordingState == AudioRecord.RECORDSTATE_RECORDING)
                        val samples = ShortArray(1280)
                        decoder.setWords(true)
                        val buffer = CommandBuffer()
                        while (active()) {
                            val count = mic.read(samples, 0, samples.size)
                            check(count > 0)
                            buffer.append(samples, count)
                            // Standby hypotheses are unstable. Only completed words have confidence and timing.
                            if (!decoder.acceptWaveForm(samples, count)) continue
                            val data = JSONObject(decoder.result)
                            val parts = data.optJSONArray("result") ?: continue
                            if (parts.length() == 0) continue
                            val words = data.optString("text")
                            val audio = buffer.command(words, parts)
                            if (audio != null) emit("final", words, audio)
                            else if (buffer.waiting) emit("final", "Amdaani")
                        }
                    } finally {
                        mic.release()
                    }
                }
            } catch (failure: Exception) {
                android.util.Log.e(name, "Offline listener failed", failure)
                emit("error")
            } catch (failure: LinkageError) {
                android.util.Log.e(name, "Offline engine unavailable", failure)
                emit("error")
            }
        }
    }

    @ReactMethod fun stop(promise: Promise) {
        generation.incrementAndGet()
        worker.execute { promise.resolve(null) }
    }
    override fun onHostResume() { foreground = true }
    override fun onHostPause() { foreground = false; generation.incrementAndGet() }
    override fun onHostDestroy() = onHostPause()
    override fun invalidate() {
        context.removeLifecycleEventListener(this)
        generation.incrementAndGet()
        worker.execute { model?.close(); model = null }
        worker.shutdown()
        super.invalidate()
    }
}

// Vosk word times are relative to the continuous stream, including silence.
// Only export audio after a completed wake phrase, never standby samples.
private class CommandBuffer {
    private val rate = 16000
    private val ring = ShortArray(rate * 12)
    private var cursor = 0L
    private var armedAt = -1L
    val waiting get() = armedAt >= 0
    private val wake = Regex("""^(?:(?:hey|okay) )?(?:am|arm|ah m) (?:danny|donnie|dani|don knee)(?= |$)""")

    fun append(samples: ShortArray, count: Int) {
        val offset = (cursor % ring.size).toInt()
        val first = minOf(count, ring.size - offset)
        samples.copyInto(ring, offset, 0, first)
        if (first < count) samples.copyInto(ring, 0, first, count)
        cursor += count
    }

    fun command(text: String, words: JSONArray): String? {
        val match = wake.find(text)
        val previous = armedAt
        armedAt = -1
        val start: Long
        if (match != null) {
            val index = match.value.count { it == ' ' }
            val first = if (text.startsWith("hey ") || text.startsWith("okay ")) 1 else 0
            var previousEnd = 0.0
            for (i in first..index) {
                val part = words.optJSONObject(i) ?: return null
                if (part.optDouble("conf", 0.0) !in 0.90..1.0) return null
                val onset = part.optDouble("start", -1.0)
                val end = part.optDouble("end", -1.0)
                if (onset < 0 || end <= onset || (i > first && onset - previousEnd > 0.15)) return null
                previousEnd = end
            }
            if (previousEnd - words.getJSONObject(first).getDouble("start") !in 0.30..1.60) return null
            val last = words.optJSONObject(index) ?: return null
            start = (last.getDouble("end") * rate).toLong()
            if (index + 1 == words.length()) {
                armedAt = cursor
                return null
            }
        } else {
            if (previous < 0) return null
            val onset = (words.getJSONObject(0).getDouble("start") * rate).toLong()
            if (onset > previous + rate * 6.5) return null
            start = maxOf(previous, onset - rate / 5)
        }
        val length = cursor - start
        if (start < 0 || length !in 1L..ring.size.toLong()) return null
        val size = length.toInt() * 2
        val wav = java.nio.ByteBuffer.allocate(44 + size).order(java.nio.ByteOrder.LITTLE_ENDIAN)
        wav.put("RIFF".toByteArray()).putInt(36 + size).put("WAVEfmt ".toByteArray())
        wav.putInt(16).putShort(1).putShort(1).putInt(rate).putInt(rate * 2)
        wav.putShort(2).putShort(16).put("data".toByteArray()).putInt(size)
        for (i in start until cursor) wav.putShort(ring[(i % ring.size).toInt()])
        return android.util.Base64.encodeToString(wav.array(), android.util.Base64.NO_WRAP)
    }
}
