package com.amdaani.app

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Arguments
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import org.json.JSONObject

class BillingMessagingService : FirebaseMessagingService() {
    override fun onNewToken(token: String) {
        InboxModule.emit("billingTokenChanged", null)
    }

    override fun onMessageReceived(message: RemoteMessage) {
        val data = message.data
        // OneSignal handles its own FCM envelope.
        if (runCatching { JSONObject(data["custom"] ?: "{}").has("i") }.getOrDefault(false)) return
        val owner = getSharedPreferences("notificationInbox", MODE_PRIVATE).getString("recipient", null) ?: return
        if (!data["storeId"].isNullOrBlank() && data["storeId"] != owner.substringBefore(':')) return
        if (!data["userId"].isNullOrBlank() && data["userId"] != owner.substringAfter(':')) return
        val title = message.notification?.title ?: data["title"]
        val body = message.notification?.body ?: data["body"]
        if (title.isNullOrBlank() && body.isNullOrBlank()) return
        val id = data["notificationId"] ?: message.messageId ?: System.currentTimeMillis().toString()
        InboxModule.emit("billingPush", Arguments.createMap().apply {
            putString("owner", owner)
            putString("title", title)
            putString("body", body)
            putString("id", id)
        })
        if (Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(this,
                Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return
        val manager = getSystemService(NotificationManager::class.java)
        val channel = "billing_updates"
        if (Build.VERSION.SDK_INT >= 26) {
            manager.createNotificationChannel(NotificationChannel(channel, "Amdaani updates",
                NotificationManager.IMPORTANCE_DEFAULT))
        }
        val intent = Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP)
        val tap = PendingIntent.getActivity(this, id.hashCode(), intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val notification = NotificationCompat.Builder(this, channel)
            .setSmallIcon(R.drawable.ic_billing_notification)
            .setColor(0xFF1A73E8.toInt())
            .setContentTitle(title ?: getString(R.string.app_name))
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setAutoCancel(true).setContentIntent(tap).setOnlyAlertOnce(true).build()
        manager.notify(id, 1, notification)
    }
}
