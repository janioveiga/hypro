package com.janioveiga.baygym;

import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.AtomicFile;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

@CapacitorPlugin(name = "BayGymVault")
public final class BayGymVault extends Plugin {
    private static final String ALIAS = "com.janioveiga.baygym.gemini";
    private static final String PROVIDER = "AndroidKeyStore";
    private static final String MODE = "AES/GCM/NoPadding";
    private static final int IV_BYTES = 12;

    private String account(PluginCall call) {
        String account = call.getString("account", "default");
        if (account == null || !account.matches("default|signed_out|[a-f0-9]{32}")) throw new IllegalArgumentException();
        return account;
    }

    private AtomicFile file(String account) {
        String name = account.equals("default") ? "gemini.bin" : "gemini_" + account + ".bin";
        return new AtomicFile(new File(getContext().getNoBackupFilesDir(), name));
    }

    private SecretKey key(String account, boolean create) throws Exception {
        String alias = account.equals("default") ? ALIAS : ALIAS + "." + account;
        KeyStore store = KeyStore.getInstance(PROVIDER);
        store.load(null);
        if (!create || store.containsAlias(alias)) return (SecretKey) store.getKey(alias, null);
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, PROVIDER);
        generator.init(new KeyGenParameterSpec.Builder(alias,
                KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256).build());
        return generator.generateKey();
    }

    @PluginMethod
    public synchronized void read(PluginCall call) {
        try {
            String account = account(call);
            AtomicFile source = file(account);
            byte[] data = source.readFully();
            SecretKey secret = key(account, false);
            if (secret == null || data.length <= IV_BYTES) {
                source.delete();
                call.resolve(new JSObject());
                return;
            }
            Cipher cipher = Cipher.getInstance(MODE);
            cipher.init(Cipher.DECRYPT_MODE, secret, new GCMParameterSpec(128, data, 0, IV_BYTES));
            byte[] plain = cipher.doFinal(data, IV_BYTES, data.length - IV_BYTES);
            JSObject result = new JSObject();
            result.put("value", new String(plain, StandardCharsets.UTF_8));
            call.resolve(result);
        } catch (FileNotFoundException absent) {
            call.resolve(new JSObject());
        } catch (Exception error) {
            call.reject("Não foi possível ler a chave protegida.");
        }
    }

    @PluginMethod
    public synchronized void write(PluginCall call) {
        AtomicFile target = null;
        FileOutputStream out = null;
        try {
            String account = account(call);
            String value = call.getString("value");
            if (value == null) throw new IllegalArgumentException();
            target = file(account);
            Cipher cipher = Cipher.getInstance(MODE);
            cipher.init(Cipher.ENCRYPT_MODE, key(account, true));
            byte[] ciphertext = cipher.doFinal(value.getBytes(StandardCharsets.UTF_8));
            if (cipher.getIV().length != IV_BYTES) throw new IllegalStateException();
            out = target.startWrite();
            out.write(cipher.getIV());
            out.write(ciphertext);
            target.finishWrite(out);
            call.resolve();
        } catch (Exception error) {
            if (out != null) target.failWrite(out);
            call.reject("Não foi possível proteger a chave neste aparelho.");
        }
    }

    @PluginMethod
    public synchronized void clear(PluginCall call) {
        try {
            AtomicFile target = file(account(call));
            target.delete();
            if (target.getBaseFile().exists()) call.reject("Não foi possível remover a chave.");
            else call.resolve();
        } catch (Exception error) {
            call.reject("Não foi possível remover a chave.");
        }
    }
}
