package com.amdaani.app

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.ViewManager
import com.facebook.react.views.view.ReactViewGroup
import com.facebook.react.views.view.ReactViewManager

class StockFormPackage : ReactPackage {
    override fun createNativeModules(context: ReactApplicationContext) = emptyList<NativeModule>()
    override fun createViewManagers(context: ReactApplicationContext) =
        listOf<ViewManager<*, *>>(StockFormManager())
}

private class StockFormManager : ReactViewManager() {
    override fun getName() = "StockFormContent"
    override fun createViewInstance(context: ThemedReactContext) = StockFormContent(context)
}

// EditText requests exclusive touch handling on DOWN. Passing that to the
// gesture root cancels the sheet's scroll gesture before the first MOVE.
// Let ScrollView distinguish vertical drags from taps and horizontal edits.
private class StockFormContent(context: ThemedReactContext) : ReactViewGroup(context) {
    override fun requestDisallowInterceptTouchEvent(disallowIntercept: Boolean) {
        if (!disallowIntercept) super.requestDisallowInterceptTouchEvent(false)
    }
}
