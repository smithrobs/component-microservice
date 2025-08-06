import * as pulumi from "@pulumi/pulumi";
import * as aws from "@pulumi/aws";
import * as awsx from "@pulumi/awsx";

export class MicroserviceComponent extends pulumi.ComponentResource {

    lb: awsx.lb.ApplicationLoadBalancer;
    cluster: aws.ecs.Cluster;

    public readonly publicUrl: pulumi.Output<string>;
    public readonly clusterName: pulumi.Output<string>;
    public readonly serviceName: pulumi.Output<string>;

    constructor(name: string, args: MicroserviceComponentArgs, opts?: pulumi.ComponentResourceOptions) {
        super("ts-component:index:MicroserviceComponent", name, args, opts);

        const ecrRepository = new awsx.ecr.Repository("repo", {
            forceDelete: true,
        }, { parent: this });

        const image = new awsx.ecr.Image("image", {
            repositoryUrl: ecrRepository.url,
            context: args.appPath,
            platform: "linux/amd64",
        }, { parent: this });

        this.lb = new awsx.lb.ApplicationLoadBalancer("lb", {
            defaultTargetGroup: { port: args.port }
        }, { parent: this });
        this.cluster = new aws.ecs.Cluster("cluster", {}, { parent: this });

        const service = new awsx.ecs.FargateService("service", {
            cluster: this.cluster.arn,
            assignPublicIp: true,
            desiredCount: 2,
            taskDefinitionArgs: {
                container: {
                    name: args.containerName || "my-container",
                    image: image.imageUri,
                    cpu: args.cpu || 256, // Default to 0.25 vCPU,
                    memory: args.memory || 512, // Default to 0.5 GB,
                    essential: true,
                    portMappings: [
                        {
                            containerPort: args.port,
                            targetGroup: this.lb.defaultTargetGroup,
                        },
                    ],
                },
            },
        }, { parent: this });

        this.publicUrl = pulumi.interpolate`http://${this.lb.loadBalancer.dnsName}`;
        this.clusterName = this.cluster.name;
        this.serviceName = service.service.name;

        this.registerOutputs({
            publicUrl: this.publicUrl,
            clusterName: this.clusterName,
            serviceName: this.serviceName,
        });
    }
}

export interface MicroserviceComponentArgs {
    /**
     * Path to a dockerized application to serve. Directory must contain a dockerfile
     */
    appPath: pulumi.Input<string>;
    /**
     * Port the application exposes
     */
    port: pulumi.Input<number>;
    /**
     * (Optional) CPU capacity. Defaults to 256 (i.e. 0.25 vCPU).
     */
    cpu?: pulumi.Input<number>;
    /**
     * (Optional) Memory capacity. Defaults to 512 (i.e. 0.5GB).
     */
    memory?: pulumi.Input<number>;

    /**
     * (Optional) Additional options for the component.
     */
    containerName?: pulumi.Input<string>;
}
