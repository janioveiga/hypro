package com.janioveiga.baygym;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle state) {
        registerPlugin(BayGymVault.class);
        super.onCreate(state);
    }
}
