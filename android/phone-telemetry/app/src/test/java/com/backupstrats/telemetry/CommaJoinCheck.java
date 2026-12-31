package com.backupstrats.telemetry;

/** Synthetic QR strings. Never read a real access point or a personal credential. */
public final class CommaJoinCheck {
    public static void main(String[] args){
        String ssid="WorldsFastest-0a1b2c", key="0123456789abcdef".repeat(2);
        String qr="WIFI:T:WPA;S:"+ssid+";P:"+key+";;";
        CommaJoin parsed=CommaJoin.parse(qr);
        assert parsed!=null && parsed.ssid.equals(ssid) && parsed.passphrase.equals(key);
        assert CommaJoin.matches(ssid,ssid) && CommaJoin.matches(ssid,"\""+ssid+"\"");
        assert !CommaJoin.matches(ssid,"WorldsFastest-0a1b2d") && !CommaJoin.matches(ssid,null);
        assert !parsed.toString().contains(key);
        for(String bad:new String[]{null,"","http://192.168.66.1:12783/",qr+"\n"," "+qr,
                qr.replace("WPA","WEP"),qr.replace("WPA","nopass"),qr.replace("WPA","WPA2"),
                qr.replace(ssid,"Home"),qr.replace(ssid,ssid+"0"),qr.replace(ssid,ssid.toUpperCase()),
                qr.replace(key,key.substring(1)),qr.replace(key,key+"0"),qr.replace(key,key.toUpperCase()),
                qr.replace(key,"#".repeat(32)),qr.replace(";;",";H:true;;"),qr.replace(";;",";"),
                qr.replace(";P:",";S:"+ssid+";P:"),qr+qr,"x".repeat(4096)})
            assert CommaJoin.parse(bad)==null;
        System.out.println("PASS exact Comma QR, quoted SSID, 20 invalid inputs including Open MAX");
    }
}
