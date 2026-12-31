// Source-only composition of the reviewed endpoint owner and typed tracker.
// No socket creation, device selection command, consent, or ordinary Start.
using System;
using System.IO;
using System.Net.Sockets;
using System.Threading;
using System.Threading.Tasks;
namespace MAX.PrivatePhoneProof {
internal sealed class NativeTrackerContext:IDisposable {
    readonly object gate=new object();
    readonly TypedUsbContinuity tracker=new TypedUsbContinuity();
    readonly Func<object,object> observe;
    readonly IDisposable pin;
    readonly object trackerSocket, generation;
    readonly Stream stream;
    bool ended,started,reading;
    NativeTrackerContext(object socket,Stream owned,object g,Func<object,object> probe,IDisposable process){
        trackerSocket=socket;stream=owned;generation=g;observe=probe;pin=process;
        tracker.Begin(g,socket);
    }
    // Native owner transfers this exact already-connected Socket. No WebView
    // endpoint, serial or externally supplied Stream is accepted here.
    internal static NativeTrackerContext TakeExistingSocket(Socket socket,string reviewedLocalAdbPath){
        PinnedDaemonGeneration p=null;NetworkStream s=null;
        try{
            p=PinnedDaemonGeneration.PinExisting(new WindowsDaemonObservation(),reviewedLocalAdbPath);
            object g=p.ObserveExistingNativeSocket(socket);
            if(g==null)throw new InvalidDataException("Existing native tracker owner unavailable.");
            s=new NetworkStream(socket,true);
            var result=new NativeTrackerContext(socket,s,g,o=>p.ObserveExistingNativeSocket(o as Socket),p);
            // The closure retains p; do not clear it after transfer.
            return result;
        }catch{if(s!=null)s.Dispose();else if(socket!=null)socket.Dispose();if(p!=null)p.Dispose();throw;}
    }
#if MAX_NATIVE_CONTEXT_MOCK
    internal static NativeTrackerContext Fixture(object socket,Stream stream,Func<object,object> probe,IDisposable pin){
        var g=probe(socket);if(g==null)throw new InvalidDataException();
        return new NativeTrackerContext(socket,stream,g,probe,pin);
    }
#endif
    bool CheckTrackerLocked(){
        if(ended)return false;
        try{if(Object.ReferenceEquals(generation,observe(trackerSocket)))return true;}catch{}
        CloseLocked();return false;
    }
    void CloseLocked(){
        if(ended)return;ended=true;started=false;reading=false;
        tracker.End(generation,trackerSocket);
        try{stream.Dispose();}finally{pin.Dispose();}
    }
    // Exactly one initial handshake, on the owned tracker socket. No target
    // transport is selected and no consent is issued.
    internal async Task<bool> StartObservationAsync(CancellationToken token){
        lock(gate){if(!CheckTrackerLocked())return false;if(started||reading){CloseLocked();return false;}reading=true;}
        try{
            await AdbSmartSocketFraming.OpenNativeTrackerAsync(stream,token);
            lock(gate){token.ThrowIfCancellationRequested();if(!CheckTrackerLocked())return false;started=true;}
            return await FrameCoreAsync(token);
        }catch{Dispose();throw;}
        finally{lock(gate){reading=false;}}
    }
    async Task<bool> FrameCoreAsync(CancellationToken token){
        var ok=await tracker.ObserveFrameAsync(generation,trackerSocket,stream,token);
        lock(gate){token.ThrowIfCancellationRequested();if(!ok){CloseLocked();return false;}return CheckTrackerLocked();}
    }
    // Future native owner must keep reading until shutdown. A frame blocked
    // waiting for an update is not a guarantee against a device changing.
    internal async Task<bool> ReadNextAsync(CancellationToken token){
        lock(gate){if(!CheckTrackerLocked()||!started)return false;if(reading){CloseLocked();return false;}reading=true;}
        try{return await FrameCoreAsync(token);}
        catch{Dispose();throw;}
        finally{lock(gate){reading=false;}}
    }
    internal NativeUsbObservation SelectObserved(ulong id){
        lock(gate){return started&&CheckTrackerLocked()?tracker.SelectObservedUsb(id):null;}
    }
    // Snapshot only: prove exact native socket belongs to the same held
    // daemon, and USB observation remains current. Not a transport-selection
    // receipt; native consent and atomic receiving authority remain separate.
    bool CheckExchangeLocked(NativeUsbObservation observation,object socket){
        if(!started||!CheckTrackerLocked()||!tracker.Current(observation)||socket==null||Object.ReferenceEquals(socket,trackerSocket))return false;
        try{
            if(Object.ReferenceEquals(generation,observe(socket))&&CheckTrackerLocked()&&tracker.Current(observation))return true;
        }catch{}
        CloseLocked();return false;
    }
    internal bool ObserveExistingExchange(NativeUsbObservation observation,Socket socket){
        lock(gate){return CheckExchangeLocked(observation,socket);}
    }
#if MAX_NATIVE_CONTEXT_MOCK
    internal bool FixtureExchange(NativeUsbObservation observation,object socket){lock(gate){return CheckExchangeLocked(observation,socket);}}
#endif
    public void Dispose(){lock(gate){CloseLocked();}}
}
}
