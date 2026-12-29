package id.cahyono.epindigital;

import android.content.Intent;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "EpinPortable")
public class PortablePlugin extends Plugin {
    @PluginMethod
    public void open(PluginCall call) {
        getActivity().startActivity(new Intent(getContext(), PortableActivity.class));
        call.resolve();
    }
}
