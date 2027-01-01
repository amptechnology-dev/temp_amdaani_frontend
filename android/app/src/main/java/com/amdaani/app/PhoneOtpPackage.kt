package com.amdaani.app

import android.app.Activity
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.Handler
import android.os.Looper
import androidx.core.content.ContextCompat
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.*
import com.facebook.react.modules.core.DeviceEventManagerModule
import com.facebook.react.uimanager.ViewManager
import com.google.android.gms.auth.api.phone.SmsRetriever
import com.google.android.gms.common.api.Status
import com.google.android.gms.tasks.Tasks

class PhoneOtpPackage : ReactPackage {
    override fun createNativeModules(context: ReactApplicationContext) =
        listOf<NativeModule>(PhoneOtpModule(context))
    override fun createViewManagers(context: ReactApplicationContext) =
        emptyList<ViewManager<*, *>>()
}

private class PhoneOtpModule(private val app: ReactApplicationContext) :
    ReactContextBaseJavaModule(app) {
    override fun getName() = "PhoneOtp"
    private val main = Handler(Looper.getMainLooper())
    private val timers = Handler(Looper.getMainLooper())
    private var receiver: BroadcastReceiver? = null
    private var session: String? = null
    private var pending = -1
    private var nextRequest = 32000

    private val results = object : BaseActivityEventListener() {
        override fun onActivityResult(activity: Activity, requestCode: Int, resultCode: Int, data: Intent?) {
            if (pending < 0 || requestCode != pending) return
            pending = -1
            if (resultCode == Activity.RESULT_OK) {
                fill(data?.getStringExtra(SmsRetriever.EXTRA_SMS_MESSAGE))
            }
        }
    }
    init { app.addActivityEventListener(results) }

    private fun fill(message: String?) {
        val id = session ?: return
        val code = Regex("(?<![0-9])[0-9]{6}(?![0-9])")
            .findAll(message ?: return).map { it.value }.distinct().singleOrNull() ?: return
        clear()
        val event = Arguments.createMap().apply {
            putString("id", id)
            putString("code", code)
        }
        app.getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
            .emit("AmdaaniPhoneOtp", event)
    }

    private fun clear() {
        timers.removeCallbacksAndMessages(null)
        receiver?.let { app.unregisterReceiver(it) }
        receiver = null
        session = null
        pending = -1
    }

    @ReactMethod
    fun stop(id: String) {
        main.post { if (session == id) clear() }
    }

    @ReactMethod
    fun start(id: String, promise: Promise) {
        main.post {
            clear()
            session = id
            val listener = object : BroadcastReceiver() {
                @Suppress("DEPRECATION")
                override fun onReceive(context: Context, intent: Intent) {
                    if (session != id || intent.action != SmsRetriever.SMS_RETRIEVED_ACTION) return
                    val status = intent.extras?.get(SmsRetriever.EXTRA_STATUS) as? Status ?: return
                    if (!status.isSuccess) return
                    val message = intent.getStringExtra(SmsRetriever.EXTRA_SMS_MESSAGE)
                    if (message != null) {
                        fill(message)
                        return
                    }
                    val consent = intent.extras?.get(SmsRetriever.EXTRA_CONSENT_INTENT) as? Intent ?: return
                    // Give a signed SMS priority over the consent prompt.
                    timers.postDelayed({
                        val activity = app.currentActivity
                        if (session == id && pending < 0 && activity != null && !activity.isFinishing) {
                            pending = nextRequest++
                            try {
                                activity.startActivityForResult(consent, pending)
                            } catch (_: RuntimeException) {
                                pending = -1
                            }
                        }
                    }, 350)
                }
            }
            try {
                ContextCompat.registerReceiver(app, listener, IntentFilter(SmsRetriever.SMS_RETRIEVED_ACTION),
                    SmsRetriever.SEND_PERMISSION, null, ContextCompat.RECEIVER_EXPORTED)
                receiver = listener
                timers.postDelayed({ if (session == id) clear() }, 300000)
                val client = SmsRetriever.getClient(app)
                val automatic = client.startSmsRetriever()
                val consent = client.startSmsUserConsent(null)
                Tasks.whenAllComplete(automatic, consent).addOnCompleteListener {
                    val ready = automatic.isSuccessful || consent.isSuccessful
                    if (!ready && session == id) clear()
                    promise.resolve(ready)
                }
            } catch (_: RuntimeException) {
                clear()
                promise.resolve(false)
            }
        }
    }

    override fun invalidate() {
        main.post { clear() }
        app.removeActivityEventListener(results)
        super.invalidate()
    }
}
