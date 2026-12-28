package com.stillwater.app;

import android.content.ClipData;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

@CapacitorPlugin(name = "StillwaterBackup")
public class BackupPlugin extends Plugin {

    private String sanitizeFileName(String rawName) {
        if (rawName == null || rawName.trim().isEmpty()) {
            return "stillwater-backup.json";
        }
        String sanitized = rawName.trim().replaceAll("[^a-zA-Z0-9._-]", "_");
        if (sanitized.isEmpty() || ".".equals(sanitized) || "..".equals(sanitized)) {
            return "stillwater-backup.json";
        }
        return sanitized;
    }

    @PluginMethod
    public void saveToDownloads(PluginCall call) {
        String content = call.getString("content");
        if (content == null) {
            call.reject("Backup content is missing.");
            return;
        }
        String safeName = sanitizeFileName(call.getString("fileName"));
        byte[] bytes = content.getBytes(StandardCharsets.UTF_8);

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ContentResolver resolver = getContext().getContentResolver();
                ContentValues values = new ContentValues();
                values.put(MediaStore.Downloads.DISPLAY_NAME, safeName);
                values.put(MediaStore.Downloads.MIME_TYPE, "application/json");
                values.put(
                    MediaStore.Downloads.RELATIVE_PATH,
                    Environment.DIRECTORY_DOWNLOADS + "/Stillwater"
                );
                values.put(MediaStore.Downloads.IS_PENDING, 1);

                Uri uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                if (uri == null) {
                    call.reject("Could not create backup file in Downloads.");
                    return;
                }

                try (OutputStream out = resolver.openOutputStream(uri)) {
                    if (out == null) {
                        resolver.delete(uri, null, null);
                        call.reject("Could not open backup file for writing.");
                        return;
                    }
                    out.write(bytes);
                    out.flush();
                } catch (Exception writeErr) {
                    resolver.delete(uri, null, null);
                    throw writeErr;
                }

                ContentValues completeValues = new ContentValues();
                completeValues.put(MediaStore.Downloads.IS_PENDING, 0);
                resolver.update(uri, completeValues, null, null);

                JSObject result = new JSObject();
                result.put("saved", true);
                result.put("location", "Downloads/Stillwater/" + safeName);
                result.put("uri", uri.toString());
                call.resolve(result);
            } else {
                File baseDir = getContext().getExternalFilesDir(Environment.DIRECTORY_DOCUMENTS);
                if (baseDir == null) {
                    baseDir = getContext().getFilesDir();
                }
                File dir = new File(baseDir, "Stillwater");
                if (!dir.exists() && !dir.mkdirs()) {
                    call.reject("Could not create backup folder.");
                    return;
                }
                File outFile = new File(dir, safeName);
                try (FileOutputStream fos = new FileOutputStream(outFile)) {
                    fos.write(bytes);
                    fos.flush();
                }

                JSObject result = new JSObject();
                result.put("saved", true);
                result.put("location", outFile.getAbsolutePath());
                call.resolve(result);
            }
        } catch (Exception e) {
            call.reject("Could not save backup file: " + e.getMessage(), e);
        }
    }

    @PluginMethod
    public void shareBackup(PluginCall call) {
        String content = call.getString("content");
        if (content == null) {
            call.reject("Backup content is missing.");
            return;
        }
        String safeName = sanitizeFileName(call.getString("fileName"));
        byte[] bytes = content.getBytes(StandardCharsets.UTF_8);

        try {
            File cacheDir = new File(getContext().getCacheDir(), "backups");
            if (!cacheDir.exists() && !cacheDir.mkdirs()) {
                call.reject("Could not prepare backup file for sharing.");
                return;
            }
            File outFile = new File(cacheDir, safeName);
            try (FileOutputStream fos = new FileOutputStream(outFile)) {
                fos.write(bytes);
                fos.flush();
            }

            Uri contentUri = FileProvider.getUriForFile(
                getContext(),
                getContext().getPackageName() + ".fileprovider",
                outFile
            );

            Intent sendIntent = new Intent(Intent.ACTION_SEND);
            sendIntent.setType("application/json");
            sendIntent.putExtra(Intent.EXTRA_STREAM, contentUri);
            sendIntent.putExtra(Intent.EXTRA_SUBJECT, safeName);
            sendIntent.putExtra(Intent.EXTRA_TITLE, "Stillwater Backup");
            sendIntent.setClipData(ClipData.newRawUri(safeName, contentUri));
            sendIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

            Intent chooser = Intent.createChooser(
                sendIntent,
                "Save Stillwater backup to Google Drive or Files"
            );
            chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

            getActivity().runOnUiThread(() -> getActivity().startActivity(chooser));

            JSObject result = new JSObject();
            result.put("shared", true);
            result.put("fileName", safeName);
            call.resolve(result);
        } catch (Exception e) {
            call.reject("Could not open share menu: " + e.getMessage(), e);
        }
    }
}
