package com.amdaani.app

import android.os.Bundle
import java.util.UUID
import com.facebook.react.ReactActivity
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultNewArchitectureEntryPoint.fabricEnabled
import com.facebook.react.defaults.DefaultReactActivityDelegate

class MainActivity : ReactActivity() {
  private var taskSessionId = ""
  override fun onCreate(savedInstanceState: Bundle?) {
    taskSessionId = savedInstanceState?.getString("taskSessionId") ?: UUID.randomUUID().toString()
    // React Navigation restores its own state; do not restore native screen fragments.
    super.onCreate(null)
  }

  override fun onSaveInstanceState(outState: Bundle) {
    super.onSaveInstanceState(outState)
    outState.putString("taskSessionId", taskSessionId)
  }

  override fun getMainComponentName(): String = "amdaani"
  override fun createReactActivityDelegate(): ReactActivityDelegate =
    object : DefaultReactActivityDelegate(this, mainComponentName, fabricEnabled) {
      override fun getLaunchOptions(): Bundle = Bundle().apply {
        putString("taskSessionId", taskSessionId)
      }
    }
}
