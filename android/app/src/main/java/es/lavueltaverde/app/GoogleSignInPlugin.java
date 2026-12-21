package es.lavueltaverde.app;

import android.os.CancellationSignal;
import androidx.annotation.NonNull;
import androidx.core.content.ContextCompat;
import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.GetCredentialException;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.libraries.identity.googleid.GetGoogleIdOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;

/**
 * Native Google Sign-In through Android Credential Manager.
 * Returns a Google ID token that the web layer sends to /api/5k-verde/auth/google.
 */
@CapacitorPlugin(name = "GoogleSignIn")
public class GoogleSignInPlugin extends Plugin {

    @PluginMethod
    public void signIn(PluginCall call) {
        String serverClientId = call.getString("serverClientId");
        if (serverClientId == null || serverClientId.trim().isEmpty()) {
            call.reject("GOOGLE_CLIENT_ID_MISSING", "GOOGLE_CLIENT_ID_MISSING");
            return;
        }

        try {
            GetGoogleIdOption googleIdOption = new GetGoogleIdOption.Builder()
                .setServerClientId(serverClientId.trim())
                .setFilterByAuthorizedAccounts(false)
                .build();
            GetCredentialRequest request = new GetCredentialRequest.Builder()
                .addCredentialOption(googleIdOption)
                .build();

            CredentialManager credentialManager = CredentialManager.create(getContext());
            credentialManager.getCredentialAsync(
                getContext(),
                request,
                new CancellationSignal(),
                ContextCompat.getMainExecutor(getContext()),
                new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                    @Override
                    public void onResult(@NonNull GetCredentialResponse result) {
                        Credential credential = result.getCredential();
                        if (!GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(credential.getType())) {
                            call.reject("GOOGLE_CREDENTIAL_UNSUPPORTED", "GOOGLE_CREDENTIAL_UNSUPPORTED");
                            return;
                        }
                        try {
                            GoogleIdTokenCredential idTokenCredential = GoogleIdTokenCredential.createFrom(credential.getData());
                            JSObject ret = new JSObject();
                            ret.put("credential", idTokenCredential.getIdToken());
                            call.resolve(ret);
                        } catch (Exception e) {
                            call.reject("GOOGLE_TOKEN_INVALID", "GOOGLE_TOKEN_INVALID", e);
                        }
                    }

                    @Override
                    public void onError(@NonNull GetCredentialException e) {
                        String type = String.valueOf(e.getType());
                        String code;
                        if (type.contains("CANCEL")) {
                            code = "GOOGLE_SIGN_IN_CANCELLED";
                        } else if (type.contains("NO_CREDENTIAL")) {
                            code = "GOOGLE_NO_CREDENTIAL";
                        } else {
                            code = "GOOGLE_SIGN_IN_FAILED";
                        }
                        call.reject("Google sign-in failed: " + e.getMessage(), code, e);
                    }
                }
            );
        } catch (Exception e) {
            call.reject("Google sign-in failed: " + e.getMessage(), "GOOGLE_SIGN_IN_FAILED", e);
        }
    }
}
