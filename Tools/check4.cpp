// SPDX-License-Identifier: GPL-3.0-or-later
// Ozz world-space tracks + Jolt GJK capsule proximity. One process per scan.
#include <Jolt/Jolt.h>
#include <Jolt/Geometry/GJKClosestPoint.h>
#include <ozz/animation/offline/raw_track.h>
#include <ozz/animation/offline/track_builder.h>
#include <ozz/animation/runtime/track_sampling_job.h>
#include <algorithm>
#include <cmath>
#include <cstdio>
#include <vector>
using JPH::Vec3;
namespace anim = ozz::animation;
namespace off = anim::offline;
struct Segment {
    Vec3 a,b;
    Vec3 GetSupport(JPH::Vec3Arg v) const {return a.Dot(v)>b.Dot(v)?a:b;}
};
static float distance(Segment s, Segment t) {
    Vec3 axis=Vec3::sAxisX(),pa,pb;
    JPH::GJKClosestPoint gjk;
    return std::sqrt(gjk.GetClosestPoints(s,t,0.00001f,1.0e12f,axis,pa,pb));
}
int main() {
    int frames,parts;
    if(scanf_s("%d %d",&frames,&parts)!=2||frames<2||frames>3601||parts<1||parts>24)return 2;
    std::vector<float> radius(parts);
    for(float &r:radius)if(scanf_s("%f",&r)!=1||!(r>0&&r<1))return 3;
    int nodes=2+2*parts;
    std::vector<off::RawFloat3Track> raw(nodes);
    for(int i=0;i<frames;i++)for(auto &track:raw){
        float x,y,z;
        if(scanf_s("%f%f%f",&x,&y,&z)!=3||!(fabs(x)+fabs(y)+fabs(z)<10000))return 4;
        track.keyframes.push_back({off::RawTrackInterpolation::kLinear,i/float(frames-1),ozz::math::Float3(x,y,z)});
    }
    off::TrackBuilder builder;
    std::vector<ozz::unique_ptr<anim::Float3Track>> tracks;
    for(auto &r:raw){
        auto track=builder(r);
        if(!track)return 5;
        tracks.push_back(std::move(track));
    }
    std::vector<Vec3> v(nodes);
    float best=1e9f;
    int nearest=0,which=-1,steps=4*(frames-1);
    std::vector<int> hits;
    for(int s=0;s<=steps;s++){
        for(int i=0;i<nodes;i++){
            anim::Float3TrackSamplingJob job;
            job.track=tracks[i].get();job.ratio=float(s)/steps;
            ozz::math::Float3 p;job.result=&p;
            if(!job.Run())return 6;
            v[i]=Vec3(p.x,p.y,p.z);
        }
        float gap=1e9f;
        for(int k=0;k<parts;k++){
            float d=distance({v[0],v[1]},{v[2*k+2],v[2*k+3]})-radius[k]-.012f;
            if(!std::isfinite(d))return 7;
            if(d<best){best=d;nearest=s;which=k;}
            gap=std::min(gap,d);
        }
        if(gap<=0)hits.push_back(s);
    }
    printf("{\"gap\":%.6f,\"step\":%d,\"part\":%d,\"samples\":%d,\"hits\":[",best,nearest,which,steps+1);
    for(size_t i=0;i<hits.size();i++)printf("%s%d",i?",":"",hits[i]);
    puts("]}");return 0;
}
